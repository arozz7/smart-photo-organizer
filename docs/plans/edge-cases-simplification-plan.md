# Edge Cases simplification plan

Status: **approved by the owner 2026-12-07. Phases 1 (Set aside), 2 (Check) and 3 (Review, the tab bar and the automatic setting) are done; phase 4 (docs and release 0.8.61) is done. The tab bar was made in phase 3 because the Review switch replaced the old Ungroupable, Background and Turned faces tabs. The Whole groups measure counts only real "not a face" signals (see aiChangeLog/feat-edge-cases-check.md).**

## Goal

Edge Cases has 9 tabs. Most were added one at a time as troubleshooting views. A finished product should ask the user three
things, not nine: *Who is this? Is this really a face? What did I throw out?*

| New tab | Question | Replaces |
|---|---|---|
| **Review** | Who is this? | Review Needed, Ungroupable, Background, Turned faces |
| **Check** | Is this really a face? | Not a Face?, Pictures?, Doubtful faces (+ junk groups) |
| **Set aside** | What did I throw out? | Ignored, Removed (and the faces the background check rejected) |

No data, repository or IPC call changes meaning; the work is the screen, the tab bar, the panels and their tests.
The only new behaviour is items 3.2 (bulk ignore of likely-background faces), 3.3 (automatic setting, off by default)
and 2.3 (junk groups in Check).

## Findings that shape the plan

- **Ungroupable** = faces the grouping step could not place in a group (`ai:findUngroupableFaces`, a plain list).
- **Background** = unnamed faces that appear in one or two photos and are far from every known person
  (`db:detectBackgroundFaces`, `FaceNoiseService`, settings `smartIgnoreSettings`). Nothing is ignored automatically; the user
  selects and presses Ignore. Both lists are lists of single faces, so they become one view.
- Faces the face check rejected are already ignored (`ignore_source = 'background_verification'`). They are not the same as
  the Background tab and belong in Set aside.
- `src/views/People.tsx` is 1294 lines (hard limit 900). Each phase moves the tab it touches out into its own component
  (move first, no logic change, as in the refactoring protocol), so the file shrinks as the tabs merge.

## Phase 1: Set aside (smallest, makes the pattern)

1. Tests first: a `SetAside` panel lists ignored faces and removed faces behind one filter (*Ignored by me*, *Ignored by the
   background check*, *Removed*); Restore works for each kind; counts show in the filter labels.
2. Build `SetAside` from the existing Ignored list and `RemovedFaces` (reuse `useRemovedFaces`; the Ignored list keeps its
   current hook). Tab bar: `ignored`, `removed` become one `setaside` tab.
3. Move the Ignored view out of `People.tsx`.

## Phase 2: Check

1. Tests first: one list with a reason label per face (*unsure detection*, *looks like a picture*, *doubtful, already
   named*); a reason filter; Keep / Ignore / Remove behave as today for each reason (Remove always asks first; faces of a
   person are taken out of the person first, as in Doubtful today).
2. `Check` panel composes the existing hooks (`useNonFaceSuggestions`, `usePictureSuggestions`, `useDoubtfulFaces`); the
   three panels become thin lists inside it. Tab bar: `nonface`, `pictures`, `doubtful` become one `check` tab with the sum
   as its badge.
3. **Junk groups** (the groups you still see in Review Needed): a group counts as *likely not faces* when at least 80 % of
   its faces are flagged by the face check or score below the detector cut-off 0.55 (faces turned 45 degrees or more are
   not counted, as in Not a Face?). Measured on the library after the clean-up: about 2,350 groups, 8,300 faces.
   Cut-offs live in settings. These groups appear in Check as a reason *whole group looks like non-faces*, shown as groups
   with all faces visible and a count-confirmed Remove or Ignore. Tests: the group measure (pure function, boundaries,
   turned faces excluded), the reason label and the confirmation text with the face count.

## Phase 3: Review

1. Tests first: a switch *Groups* | *Single faces* | *Turned faces*; each shows what its old tab showed; the two banners
   ("not shown here because...") are gone because those faces now live in Check, and Check says so in one line.
2. **Single faces** = Ungroupable + Background as one list. Faces that `detectBackgroundFaces` marks get the label *likely
   background* and sort first. A button **Ignore all likely background faces (N)** shows N and a few sample faces, asks to
   confirm, and ignores them (reversible in Set aside). Tests: label and order, the button's count, the confirmation, that
   only background-labelled faces are ignored.
3. **Automatic setting, off by default**: *Ignore likely background faces automatically* in Settings (Face check
   section). When on, it runs after a scan with the same rule and thresholds as the button, in batches, and yields to
   scans. Tests: off does nothing, on ignores only labelled faces, never a face with a person, respects the thresholds
   from `smartIgnoreSettings`, stops when a scan starts.
   *Open decision:* `ignore_source` only accepts `user` and `background_verification` (CHECK constraint). I propose to record
   these as `background_verification` and show them in Set aside as *Ignored by the background check*; a new value would need
   a table rebuild.
4. The Turned faces and Pose buttons keep their behaviour; `edgeCaseIntent` ('Find profile views') opens Review on *Turned
   faces*.
5. Badge cost: `detectBackgroundFaces` calls the Python engine and is slow, so the Review badge does not wait for it; the
   *likely background* count appears when the Single faces view is opened.

## Phase 4: Tab bar, docs, release

1. `EdgeCaseFilterType` becomes `'review' | 'check' | 'setaside'`; `EdgeCaseFilters` shows three tabs with counts.
2. Update README, `docs/guides/user_manual.md` (Edge Cases chapter rewritten around the three questions),
   `aiChangeLog/feat-edge-cases-simplification-*.md`, release 0.8.61.
3. `scripts/dev/verify.ps1`, privacy scan of the staged diff, one commit per phase.

## Risks

- The Review switch must not change what faces `Review Needed` shows (the same hidden-face rules stay); covered by keeping
  the existing tests green before moving anything.
- Automatic ignore is the only action that changes data without a click: off by default, reversible, logged to the main log
  with a count, and never touches a face with a person.
- Existing saved UI state or deep links that name old tabs (`profile`, `nonface`, ...) are mapped to the new tab and switch.

## Not in this plan

Junk-group *automatic* removal, Compact database (VACUUM), speed-ups of `findUngroupableFaces`.
