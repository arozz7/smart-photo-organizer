# Fix: the background work panel froze the window (0.8.50)

**Symptom** (0.8.50 `main.log`): `[Lag]` lines every 10 s from 13 s after start-up, 4 to 5 s each (worst 7.5 s), window focused. 0.8.48 had six lines, all under 0.6 s.

**Cause:** my panel (phases 1 to 3). The status bar asked `background:getWork` every 10 s, and each request ran counts on the main process that were not cached: the three visibility checks and the picture check (0.55, 0.63 and 1.06 s measured read-only on the production library), the re-match count of undoable faces (0.54 s), and the cached ones whenever they were due. About 3 to 4 s per request. I had timed the face-check and caption counts, but not these, and had cached only some.

**Fix**
- `cachedValue` (was `cachedCount`) with a `HeavyGate`: every heavy count is reused for 5 minutes and at most one is refreshed per request (2 s gap), so no request blocks for more than about a second.
- The three visibility checks take their counts from that cache (`FaceVisibilityService.statusFor(counts)`; `getStatus()` is unchanged for the Settings cards). Until the first count is made the number left is shown as unknown.
- Re-matching uses `RematchService.getProgress()` (no count of undoable faces).
- The status bar asks every 30 s instead of 10 s.
- A job whose status takes 250 ms or more to read is named in `main.log` (`[BackgroundWork] The status of <job> took N ms to read.`).

**Tests:** cachedValue and gate (7), statusFor, getProgress, slow-read warning (2), unknown count (1).
**Not yet checked:** a new build against the real library; look for `[Lag]` lines and `[BackgroundWork]` warnings.
