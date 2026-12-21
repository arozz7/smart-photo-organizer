# Unused code, group B: age and pose backfill

From `docs/plans/unused-code-sweep.md`. Face Data Health replaced both passes.

## Removed
- `BackgroundAgeRescanService` and its test, `AgeBackfillCard`, `useAgeBackfill`, `usePoseBackfill`.
- Five age channels (`db:getAgeBackfillStatus`, `db:startAgeBackfill`, `db:cancelAgeBackfill`, `db:pauseAgeBackfill`, `db:resumeAgeBackfill`) and two pose channels (`db:getPoseBackfillStatus`, `db:processPoseBackfillBatch`), the start-up resume timer, and the two window messages nobody listened to (`age-rescan-progress`, `age-rescan-complete`).
- Found by the second search: `FaceRepository.getFacesNeedingPoseBackfill`, `getPoseBackfillCount`, `updateFacePoseData`, `PythonAIProvider.extractAgeFromFace` and its line in the settlement test, and a stale comment in `DatabaseManagementSection`.

## Behaviour
- An age pass interrupted long ago no longer resumes when the app starts. Nothing starts one any more.
- The engine command `extract_age` is now unused; it goes in group E (needs an engine rebuild).
