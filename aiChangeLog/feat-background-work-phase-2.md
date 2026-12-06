# Background work panel, phase 2: the rows, and a faster quit

## Panel (UI)
- New `useBackgroundWork(intervalMs, enabled)` hook: asks `background:getWork` while the component is on screen; an unchanged answer causes no re-render; a failed request keeps the last answer.
- New `JobRow` (`src/components/queues/JobRow.tsx`) and `src/utils/jobWords.ts` (`describeJobState`, `isWorking`): state in words with a symbol and colour, "N left", set-aside count, last problem, and a pointer to Settings for jobs with a mode.
- `BackgroundWorkCard` lists the other jobs (face check, photo descriptions and tags) above face grouping, which keeps its own row and progress bar (fed every second while it runs, so it is not listed twice). Polls every 5 s while the Queues page is open.
- `StatusBar` no longer shows "Grouping Faces: n / m". It shows "Background: <jobs that are working>" with a link to the Queues page, and appears whenever a background job works (before, face checks and descriptions were invisible). Asks every 10 s.
- Card, row and progress bar moved to colour tokens (palette baseline lowered).

## Faster quit (engine)
Found in the 0.8.48 log: quitting waited 8 s for a face check the engine was running for background work, then 3 s more, then ended the engine.
- `PythonAIProvider.stopIfOnlyBackgroundWork()`: when everything in line for the engine is background work (redone later; a face is only changed on an answer), the engine is ended at once. With a request the user waits for in line, or with nothing in line, nothing changes (the normal stop gives the engine its time).
- `stop(graceMs)` takes the grace period; `main.ts` calls the new method first when quitting.

Tests: jobWords (7), useBackgroundWork (5), JobRow (6), BackgroundWorkCard (+3), StatusBar (4), provider stop (+3).
Not checked: the running app; the quit time with a real engine.
