# Plan: Review Needed groups full of faces that were never checked

**Status:** approved 2026-12-06, then put on hold the same day: see the correction below. No code is written yet.

**Correction 2026-12-06 (found while starting phase 1; phases 1, 2 and 5 are on hold, nothing was built):** the face check only queues faces with a detector score **below 0.75** (`VISIBILITY_MAX_DETECTOR_SCORE`). Measured read-only: that queue is 20,227 faces and **20,127 are already scored (99.5%)**. The other 85,700 unassigned faces (43,292 at 0.75 to 0.85, 42,398 at 0.85 to 0.95) are never shown to the model by design. So section 2's "81% unchecked, about 14 hours" and the advice to press Run now are wrong: the check is finished for what it covers, and the junk in the screenshot group has a detector score of 0.75 or more. Of the scored faces 11,270 got a doubt answer of 1 or more (already moved out of Review Needed). Raising the cut-off to 0.85 would add 43,292 faces, about 7 hours of model time at 0.6 s per face (12,679 of them turned). Phase 1 as written would show most groups as mostly unchecked, which is true but not useful; the open question is the cut-off (decision for the owner), then phase 3's measurement should be run on the band 0.75 to 0.85 first.

## 1. What the owner saw
In Review Needed a group of 126 faces with a suggested name (Accept button) shows ears, backs of heads, hands and flowers (0.8.53 screenshot). The owner asked whether grouping is wrong or whether the scan must finish first.

## 2. Measured on the production library (read-only, 2026-12-06)
| | Faces |
|---|---|
| Unassigned and eligible for Review Needed | 105,912 |
| Turned 45 degrees or more | 22,822 |
| Already scored by the face check (vision model, `face_visibility`) | 20,128 (19%) |
| Not yet scored | about 85,800 |
| Turned and scored | 6,256 of 22,822 |
| Faces with a suggestion | 2,124 (827 turned) |
| Pictures check (`picture`) | 136,856 scored: this one is complete |
| Not a Face? list / Pictures? list / Turned faces tab | 6,506 / 1,782 / 0 |

The face check costs about 0.6 s per face on this machine (`docs/measurements/non-face-and-picture-faces.md`), so the 85,800 unscored faces are about 14 hours of model time. It runs only when the owner is away (default), or when "Run now" is pressed in Settings > Database Management, and it scores the person with most faces first.

## 3. Why the groups look wrong
- Grouping compares how faces look. Hands, ears and flowers that the detector called faces have no real pose: their yaw reads near zero, so the existing rule (a group of mostly turned faces carries no suggestion, `clusterMaySuggest`) does not catch them, and the group still gets a name from its forward-facing members.
- The face check is what moves such faces out (into Not a Face?), but 81% of the unassigned faces have not been checked. **So yes, part of this is the scan not being finished; but it will take days of away-time at the default, and until then the groups are shown and offered for Accept as if they were sound.**
- Separate from this: the Turned faces tab (profile suggestions) shows 0. Not yet investigated (it may only fill when its comparison has run); to be checked in phase 1.

## 4. Proposed changes (small to larger; each a separate commit)
1. **Say how much of a group was checked (safe, small).** Each group shows "N of M faces checked by the model", and a group where fewer than the set share (default 90%) is checked shows a notice and no one-click Accept All: accepting stays possible per face, or after choosing "Accept anyway". Counts come from one indexed read per page, timed on the real library first.
2. **Check the faces that matter first.** The face check takes the faces of the largest Review groups and those with a suggestion before the rest, instead of the person with most faces first (which suits the assigned-faces list, not Review). Only the order changes.
3. **Measure a free pre-filter before spending model time.** On the 20,128 scored unassigned faces, test whether detector score, face size, blur and quality predict a high model answer (no clear face). If a rule gets most of the junk at a low false-positive rate, use it to order the queue (phase 2) and to mark groups, never to hide a face by itself. Report the numbers first; nothing ships on a guess.
4. **Frontal poses first in Review (optional, tiny).** The Pose button (All, Frontal, Profile) opens on Frontal. View only; nothing is hidden or changed in the library.
5. **Turned faces tab:** find out why it is 0 and report (no code unless it is a bug).

## 5. Tests first
- Phase 1: a pure function gives the checked share of a group (empty, partial, complete, unscored faces); the group component shows the notice below the share and no Accept All; per-face accept still works; the read is parameterised and tested against a small real-shape database.
- Phase 2: the queue order puts faces of large groups and faces with a suggestion first, keeps every face in the queue exactly once, and does not change what is scored.
- Phase 3: a script, not app code, with its numbers saved in `docs/measurements/`.

## 6. Not included
Changing how groups are built (clustering settings, the engine), automatic hiding or assigning, deleting anything, a faster model. The face check keeps its own settings (away only by default).

## 7. Risks
Low for 1, 2 and 4: they read and reorder. The read in phase 1 sits on a page that is polled, so it is timed on the real library before it is used and cached like the other heavy counts (lesson from the 0.8.50 lag).

## 8. Decisions needed
1. Approve phases 1 to 5 as written, or a subset (recommended: 1, 2, 3 and 5; 4 as the owner prefers).
2. The checked share below which Accept All is off: 90% proposed.
3. Meanwhile (no code): the owner can press **Run now** on the face check card (Settings > Database Management) while away, about 14 hours for the rest.

## 9. Sample test result (2026-12-06, read-only; 300 random faces from the 0.75 to 0.85 band, scored by the shipped model, images not kept)
- Doubt answer at 1 or more: 22% (the already-checked band below 0.75: 56%); at 2 or more: 5%; at 3 or more: **0.7%** (2 of 300; below 0.75: 16%). None at 4 or more.
- Looking at the 24 highest answers: about 4 were not faces (a dark blob, two black crops, a fire-like smear) and 3 were toys or statues; the rest were real faces in profile, blurred or dark. The turned faces in the middle of the range (answer 0.7 to 1.5) were all real profile faces.
- Free signals do not predict it well here (AUC for an answer of 2 or more: detector score 0.67, quality 0.59, blur 0.56, turn 0.56).
- **Conclusion:** widening the check to 0.85 would cost about 7 hours and find perhaps 300 to 2,000 doubtful faces, most of them real profiles. **Not worth it; the cut-off stays at 0.75.** Phase 3 (free pre-filter) is answered: no useful rule. Phases 1 and 2 are dropped. What remains for the groups in the screenshot is the Not a Face? cut-off setting (faces scored 1 to 2 stay in Review Needed), which is the owner's call, and phase 4 (open the Pose filter on Frontal) and phase 5 (why Turned faces shows 0).
