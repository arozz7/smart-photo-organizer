# Unused code, group A: channels the window never calls

From `docs/plans/unused-code-sweep.md`.

## Removed
- `db:query` (it ran any SQL the window sent), `db:restoreFace`, `db:deleteFaces`, `db:unconfirmFaces`, `db:getRecoveredFaces`, `db:recoverFaces`, `person:getPeopleWithAlerts` (`electron/ipc/dbHandlers.ts`).
- `ai:addFacesToVectorIndex`, `ai:searchIndex`, `ai:verifyFace` (`electron/ipc/aiHandlers.ts`).
- Found by the second search: `BucketRepository.getRecoveredFaces` and `recoverFaces`, `PersonRepository.getPeopleWithActiveAlerts`, `toIndexFaces` in `faissSync.ts` with its test, and the `db:query` line in `docs/specs/comprehensive_features.md`.

## Behaviour
- No change for the user: nothing in the window called these channels.
- The engine commands behind two of them (`add_faces_to_vector_index`, `search_index`) stay until group E.
