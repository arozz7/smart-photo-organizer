# Photos that were imported but never scanned (0.8.39)

Plan: `docs/plans/face-check-unscanned-queues-plan.md`, part B.

## Problem
Thousands of photos in a large library had no scan record. The only way to queue them took the first 1,000 photos without a blur score, including ones that always fail, so it could not get past them. What was waiting existed only in the list the window saved.

## Behaviour
- "Waiting" is read from the library: no scan record, no faces, no blur score, file not marked missing.
- Queues page: the "Queue Recovery" card and its button are replaced by **Photos Not Yet Scanned**: the number, a remembered switch, the number of files that could not be reached, and the number that failed.
- While the switch is on, the queue is filled with 500 photos each time it runs empty, on any page. Turning it on starts or resumes the queue; automatic top-ups never do. **Clear** switches it off.
- A file that cannot be reached is not handed to the queue.
- An analysis that fails because the file cannot be reached is **no longer recorded** as a scan, so a disconnected drive cannot turn waiting photos into failed ones.
- A photo handed out once is not handed out again until the switch is toggled or the app restarts.
- Rescanning a folder also queues its never-scanned photos (no clean rescan).

## Database
Migration 012 `unscanned_indexes`: two indexes, no data change. The library is backed up first, as for every upgrade. On a copy of a 62,000-photo library the count went from 120-155 ms to 29 ms, and the next batch takes about 1 ms.

## Files
- New: `012_unscannedIndexes.ts`, `UnscannedPhotoRepository.ts`, `UnscannedScanService.ts`, `UnscannedScanDeps.ts`, `unscannedHandlers.ts`, `unscannedPhotos.ts`, `useUnscannedScan.ts`, `useUnscannedRefill.ts`, `UnscannedPhotosCard.tsx`, `UnscannedRefill.tsx`, `utils/fileExists.ts`
- Moved `fileExists` from `sendToHandlers.ts` -> `electron/utils/fileExists.ts`
- Changed: `AnalysisResultSaver.ts`, `scanQueueItems.ts`, `ScanContext.tsx`, `Queues.tsx`, `main.tsx`, `main.ts`, `migrations/index.ts`
- Removed, no longer used (approved by the owner): the `db:getUnprocessedItems` handler, `PhotoRepository.getUnprocessedPhotos` and its test

## Tests added
The waiting-photo queries and their query plans, the migration, the batch service, the requests, the refill, the card, the folder rescan case and the unreachable-file case.

## Assumptions and risks
- Not tried in the app window.
- A file that is present but cannot be opened is still recorded as failed and not retried.
- A drive disconnected in the middle of a batch: those photos leave the queue unrecorded and wait for the switch to be toggled or the next start.
