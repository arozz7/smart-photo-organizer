# Background work panel, phase 1: the status contract (backend)

New (all under `electron/core/services/backgroundWork/` unless noted):
- `jobStatus.ts`: `JobFacts` (what a job's adapter reports), `describeJob` (maps facts to one of six states: running, waiting-for-scan, waiting-until-away, cannot-run, off, nothing-to-do) and the Zod `jobStatusSchema`.
- `BackgroundWorkService.ts`: reads all jobs at the same time; a job that throws or takes over 2 s is shown as unreadable and never holds up the others.
- `jobSources.ts`: adapters for face grouping and for the two jobs with a "when may it use the GPU" choice (face check, photo descriptions and tags).
- `cachedCount.ts`: reuses a count for a minute. Measured read-only on the production library: caption count 256 ms, face-check counts about 400 ms, too slow to run every 5 s on the main process.
- `createBackgroundWork.ts`: the glue to the real services; `electron/ipc/backgroundWorkHandlers.ts`: `background:getWork`, validated with Zod, returns `[]` on any failure or invalid answer.
- `FaceRepository.countOrphanFaces` and `ORPHAN_COUNT_SQL` (same conditions as the existing orphan list, so the partial index applies).

No UI change yet (phase 2). Remaining jobs (duplicates, file identity, search index, propagation, others) follow in phase 3.

Tests: jobStatus (10), BackgroundWorkService (5), jobSources (9), cachedCount (4), backgroundWorkHandlers (4).
Risks: counts can be up to a minute old; the face-check count adds suspect and orphan faces.
