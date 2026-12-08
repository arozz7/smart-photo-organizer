# Name the call behind a freeze

The 0.8.52 log showed 2-4 s blocks (`[Lag]`) after opening Review Needed and after each Doubtful action, with no line saying which call caused them. Measured read-only on the library, the pieces add up to about 2 s of main-thread work: loading every unassigned face with its descriptor (0.7 s read + 1.0 s conversion, about 665 MB, done by `ai:getClusteredFaces`, `ai:findUngroupableFaces` and one more), the Review face list (`db:getAllFaces`, 0.6 s), the unassigned count (0.4 s), the people list (0.2 s). No single query explains 3 s, so nothing is changed yet.

- New `electron/utils/slowHandlerLog.ts`: `timeHandlers` wraps `ipcMain.handle` for the handlers registered after it and logs `[Slow] <channel> took N ms` at 250 ms or more. Installed in `main.ts` before the handlers register. Answers and errors pass through unchanged.
- Tests: `tests/backend/unit/slowHandlerLog.test.ts` (4).
- Next: read the `[Slow]` lines from a session that opens Review Needed and works in Doubtful faces, then fix the calls named (the likely first one: not loading every descriptor when the remembered clustering still fits).
