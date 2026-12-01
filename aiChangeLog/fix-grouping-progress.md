# Face grouping progress, and a Background Work card on the Queues page (0.8.43)

## The fault
The status bar could sit at "Grouping Faces: 0 / 1778" while grouping ran normally. A total was saved once and never reset. Progress was worked out as that total minus the faces waiting, shown as 0 when negative.

## Changes
- One value is saved: the faces grouped in the current run (`grouping_run_done`), written in the same transaction as the faces it counts. The total is that number plus the faces still waiting, so it rises when faces arrive during a run and survives a restart.
- A run ends when nothing is left that can be grouped, and the next one starts at zero.
- `BackgroundBucketingService.getStatus()` reports the state (running, waiting, trying again, nothing to group), the counts and the time left from the pace of recent batches.
- Moved the status request from `electron/ipc/dbHandlers.ts` to `electron/ipc/groupingHandlers.ts`.
- A batch that comes back unchanged is shown as "Trying again" and run again after a minute. Before, it was skipped from then on (0.8.44).
- New **Background Work** card on the Queues page with face grouping as its first row (the first part of "Background work on the Queues page" in `docs/plans/face-check-unscanned-queues-plan.md`). New `ProgressBar` component, shared with the queue's own bar.
- Removed the saved total and offset, their accessors, and three unused default settings. Old rows in a library are left as they are and not read.

## Tests
- New: `groupingStatus.test.ts`, `recentPace.test.ts`, `groupingHandlers.test.ts`, `BackgroundWorkCard.test.tsx`; run counting and states in `BackgroundBucketingService.test.ts`.

## Not covered
- The ignored-face re-check keeps its own counter, which is reset each time it is started.
