# Diagnostics: window state in the lag log, engine shutdown timing

Why: the log shows "[Lag] main process blocked 10 times in 10 s (worst ~1000 ms)" while idle, and "The engine did not exit in time; ending it" at
every close. The first looks like Windows slowing the timers of a hidden or background window rather than a freeze; the second has no timing to show where
the time goes. These changes only add log lines; nothing else changes.

- `electron/utils/windowStateLabel.ts` (new, tested): the lag line now ends its activity with the window state: `window focused`,
  `window in background`, `window minimized`, `window hidden` or `no window` (for example `while: idle, window minimized`).
- `PythonAIProvider.closeEngine`: logs how many milliseconds the engine took to exit after its input was closed (with exit code), or how long it had
  been waiting when it was ended.
- `src/python/main.py`: logs when its input closes, when the command loop ends and when the process starts running its exit handlers.
  The engine must be rebuilt (`node scripts/build-python.js`) for these lines to appear.

How to read them: in `main.log`, compare the `[Lag]` lines' window state with the periods the window was in front. In `python.log`, the three engine
lines at the end of a session, with their timestamps, show whether the delay is before the loop ends (a command still running) or after (library teardown).
