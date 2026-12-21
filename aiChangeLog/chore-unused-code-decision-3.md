# Unused code sweep, decision 3: `FaceDataUpgradeService.resumeIfNeeded`

Removed `resumeIfNeeded`, which nothing called. It was not connected at start-up (the plan's first choice) because `stop()` leaves the
"active" flag set (only `cancel()` clears it), so an upgrade the user had stopped would restart by itself on the next launch, using the engine heavily.
An interrupted upgrade is started again by hand, as before. `docs/plans/unused-code-sweep.md` has a status section.
