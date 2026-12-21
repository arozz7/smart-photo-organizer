# Unused code, group D (part 1): repository methods and helpers

From `docs/plans/unused-code-sweep.md`.

## Removed
- `AppStateRepository.isScanPaused`, `wasLastShutdownClean`; `BucketRepository.getBucketsWithCounts`; `DuplicateGroupRepository.getPendingGroups`, `deleteGroup`; `FaceRepository.unassignFaces`, `getFacesByBucket`, `cleanupDuplicates`.
- Used only by their own tests, now removed with them: `FaceRepository.getUnclusteredFaces`, `getFaceById`, `getAllDescriptors`, `countOrphanedFaces` (and `ORPHAN_COUNT_SQL`, with its two index checks); `PrsClient.pollUntilDone` (and its timer and sleep helper); `l2Distance`; `isStandardImageExtension`; (`rankingLogit` was kept: two tests use it as the written-out formula).

## Behaviour
- None.

## Found, not removed
- `AppStateRepository.recordCleanShutdown` still writes `last_clean_shutdown`, which nothing reads now. It runs through the quit handler and its test; left for a later change.
