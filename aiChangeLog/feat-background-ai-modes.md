# Background AI run modes, Run now across restarts, rebuild banner removed (0.8.34)

**Branch:** `feature/pictures-suggestions`.

## Why
- Captions and face verification used the GPU whenever the app was open and no scan was running, with no way to hold them.
- "Run now" on the three face checks was kept in memory only: restarting the app silently went back to "only when away".
- "Face Index Needs Update" asked for a rebuild that `BackgroundFaissSyncService` already does by itself, and the counter behind it stayed up after the index was current.

## Files created
- `electron/core/services/BackgroundAiPolicy.ts`, `BackgroundAiPolicyDeps.ts`: Off / only when away (default, 5 minutes) / whenever idle, saved in app state.
- `electron/ipc/backgroundAiHandlers.ts`: `backgroundai:getSettings`, `setMode`, `setAwayMinutes` (Zod).
- `src/hooks/useBackgroundAi.ts`, `src/components/BackgroundAiCard.tsx`, `src/components/RunModeControls.tsx` (moved out of `FaceCheckCard.tsx`).

## Files modified
- `BackgroundCaptionService.ts`, `BackgroundVerificationService.ts`: wait while the policy holds the work (injected in `main.ts`).
- `FaceVisibilityService.ts`: "Run now" is stored per check (`<modeKey>_run_now`); it ends when nothing is left or when a run mode is chosen.
- `DatabaseManagementSection.tsx`: the new card.
- Removed: the banner in `People.tsx`; `faissStaleCount`, `rebuildFaissIndex`, `isRebuildingIndex` in `PeopleContext.tsx`; `ai:getFaissStaleCount`; the counter in `dbHandlers.ts`, `store.ts`, `FaissIndexService.ts`. The old setting stays in `ConfigService` as deprecated. The manual "Rebuild Face Search Index" button stays.

## Behavior changes
- **New default:** captions and face verification now run only after 5 minutes without input. Choose "Whenever no scan or AI work is running" for the old behavior. While they wait, new uncertain detections stay unverified.
- A command already running in the engine finishes before the work pauses.
- Choosing any run mode on a check card stops a "Run now" in progress.

## Tests (written first)
`BackgroundAiPolicy.test.ts`, `backgroundAiHandlers.test.ts`, `BackgroundCaptionService.test.ts`, `BackgroundAiCard.test.tsx`; additions to `BackgroundVerificationService.test.ts` and `FaceVisibilityService.test.ts`.

## Removed
`FaceRepository.countInSearchIndex` and `FaceRepositoryIndexCount.test.ts` (added in 0.8.33 for the banner), deleted with the owner's OK.
