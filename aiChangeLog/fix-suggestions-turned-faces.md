# Fix: no person suggestions from faces turned away from the camera

Problem: a group in Edge Cases > Review needed showed 103 crops of ears and backs of heads with a suggested person and an
Accept button. Such faces carry no features the model can use; they look alike to each other and match somebody by chance.

Rule (`electron/core/services/suggestionEligibility.ts`): a face is used for a suggestion only when its head turn (yaw) is
known and within 45 degrees; a group carries a suggestion only when more than half of its faces qualify.

Applied in:
- `ai:getClusteredFaces` (the live suggestion for a group): groups that fail get none; others are matched from their forward-facing faces only.
- `BackgroundBucketingService` pass 1: turned-away faces are not matched to people; they go to discovery grouping.
- `ClusterRow` via `src/utils/clusterSuggestion.ts`: stored per-face suggestions and the live fallback use the same rule.

New: `FaceRepository.getUnassignedYaws`.
Tests: suggestionEligibility, clusterSuggestion, getUnassignedYaws, BackgroundBucketingService (turned faces never matched).

Not changed: scan-time suggestions stored on faces (ignored for display now), faces already assigned by earlier runs, the 45 degree
limit is a single constant to tune. Existing assigned faces are not touched.
