# Plan: the face check, unscanned photos, and background work on the Queues page

**Status:** approved 2026-11-29 (written the same day). Order: A, B, D, C, one pull request each. Each task gets a failing test first. A1 is built (0.8.38), B is built (0.8.39) and D is built (0.8.40). A2, A3 and C are not started.

## A. The background face check ignores real faces

### Measured
| Observation | Value |
|---|---|
| Sample of 80 rejections with the reason "person" or "unknown", looked at by eye | about 20 plainly visible faces; most others very dark or tiny; a few helmets and backs of heads |
| Faces ignored by the check on unmatched faces | 18,908 |
| of those, detector score 0.7 or higher | 18,891 |
| of those, strong face descriptor (norm 14 or more) | 12,766 |
| of those, strong and at least 60 px wide (like 99% of confirmed named faces) | 10,045 |
| Logged model answers that said "No" | 14,248 of 15,520 |

The model often answers "No" while naming the object "person", with the same few confidence values repeated. A strong descriptor is a sign of a usable face, not proof of one.

Faces rejected by the other path (uncertain detections) were recorded as the user's own ignores until 0.8.36 was corrected. Earlier ones can only be identified from saved logs.

### A1. Stop the harm (0.8.37)
- The check no longer ignores a face. A "not a face" answer is saved as a suggestion that the user reviews; the face is left as it is.
- A suggestion counts as "asked", so the face is not asked about again.
- Captions and face verification get separate settings.

### A2. Measure, then decide
- A local, read-only evaluation on faces with a known answer: confirmed named faces (are faces) and faces the user ignored as not faces.
- Compare: today's rule; "No" counted only when it names a non-person object; a reworded question; detector score and descriptor strength with no model.
- Report how often each says "No" to a real face and "Yes" to a non-face. The owner decides whether the model check stays. Uses the GPU: run with the app closed.

### A3. Give back wrongly ignored faces
- After a backup, in one transaction, with an undo: faces ignored by the check become unignored and unassigned, so grouping and matching pick them up.
- Offered in parts: strong and wide first (10,045), then the rest. Includes faces 159873 and 159013.
- Runs only after A1, and only on the owner's approval of the counts.

## B. Photos that were imported but never scanned

### Measured
- 62,123 photos; **10,829 never scanned** (no scan record, no faces). 15 more were tried and failed.
- The Queues button "Find & Clean Up Unprocessed Items" takes the first 1,000 photos without a blur score, including the 15 failed ones, and cannot reach the rest until those are done.
- What is waiting to be scanned exists only in the list the window saves. If the app stops between importing and saving that list, nothing remembers those photos.

### Fix
- "Waiting to be scanned" is read from the library itself: photos with no scan record. A crash cannot lose it.
- The Queues page shows that number, with one switch to scan them all. The queue is topped up 500 at a time as it empties, which keeps the saved settings file small. The switch is remembered; Pause works as today.
- Rescanning a folder also queues its never-scanned photos.
- Failed photos are not retried automatically; the card shows how many there are. (Analysis failures are kept in the scan record, not in the scan errors list.)

## C. Background work on the Queues page
Today the page shows only the photo scan queue.

- A "Background work" panel, one row per job: photo scanning, face check, grouping, captions, duplicate check, file identity, search index, re-matching, picture checks, face visibility, age estimates, suggestion propagation.
- Each row: state (running, waiting until you are away, waiting for a scan, cannot run, off, nothing to do), how much is left where that is cheap to count, last problem, and set-aside items.
- Controls only where a job already has them (mode, run now, pause). No new controls in the first version.
- One small status interface per job, collected by one service; the page asks only while it is open; counts use indexed queries.
- `Queues.tsx` (512 lines) is split into components as part of this.

## D. System status panels on the Queues page

### D1. Make the page cheap first
- Measured on a copy of a library with 51,905 scan records: the page's statistics take about 33 ms on the main process after **every scanned photo**, and run a second time while the page is open.
- While the page is open, each photo also waits an extra second before it is scanned.
- Fix: read the statistics only while the page is open (every 5 seconds), find the newest records by their number (no new index, so no second library backup), and remove the extra second; put it back if the page is not responsive.

### D2. Useful details
- Engine mode (GPU, CPU, safe mode) at the top, and the device face detection really uses.
- Vision model: off, not loaded, or loaded and where (today: "Lazy Loading...").
- Photo enhancement: available, or why not.
- AI runtime: found or missing, and its folder. Graphics memory used and total. App version.
- Honest labels: "Scanned in the last hour"; "Best" marked as this session; statistics shown from the library before the first scan of a session.
- The engine reports only what it already knows; asking must not load a model. Needs an engine rebuild.

### D3. Graphs and motion
| Item | Shows | Data |
|---|---|---|
| Progress bar with time left | queue done and an estimate | queue length, recent average |
| Speed line | seconds per photo, last 50 | already read |
| Time split bar | loading, faces, tags | already read |
| Library ring | scanned, waiting, failed | counts from B, one more for scanned |

- Graphs are small hand-drawn SVG: no chart library.
- Motion: short transitions on bars, a pulse while running, rolling digits on the queue and waiting counts (NumberFlow, one new dependency; licence and version checked first).
- Nothing moves while idle or while the window is hidden; reduced motion is respected.
- `Queues.tsx` is split into one component per panel.

## Decisions (made 2026-11-29)
1. A1: "not a face" answers are saved as suggestions to review.
2. A1: captions and face verification have separate settings.
3. B: one switch works through all unscanned photos.

## Status of part C (2026-12-05)
Phases 1 to 3 done: status contract and collector (`electron/core/services/backgroundWork/`), job rows and status-bar line, all jobs listed (see `aiChangeLog/feat-background-work-phase-1.md` to `-3.md`). Open: the owner's look at the panel in a build; no new controls (as planned).
