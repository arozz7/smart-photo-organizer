# Background work panel, phase 3: the remaining jobs

The Queues page now lists every background job:
- **Face visibility check, visibility check of named faces, picture check** (`visibilitySource`): from the status their shared service already reports (state, faces left, last error, mode and "run now").
- **Re-matching faces** (`rematchSource`): faces left while a run is in progress.
- **Duplicate check, face search index, suggestions from nearby photos** (`periodicSource`): no count, only whether a pass is in progress or due; a failed pass is shown as the last problem. Small read-only getters added: `BackgroundDuplicateCheckerService.getActivity()`, `BackgroundFaissSyncService.getActivity()`, `BackgroundPropagationService.isPassRunning()`.
- **File details of older photos** (`backlogSource`): count cached for a minute (measured 100 ms on the production library).
- `createBackgroundWork` takes the services as one object (`BackgroundServices`); `main.ts` passes them.
- Card: jobs that are working, waiting or have a problem are listed; jobs that are finished or off (and have no problem) are folded into one line the user can open ("N more jobs have nothing to do or are off").

Not included: age estimates (no such job exists in the app). Duplicate check shows no count of unhashed photos (not cheap to read).

Tests: jobSources (+15), FaissSync activity (2), BackgroundWorkCard (+2, one changed).
