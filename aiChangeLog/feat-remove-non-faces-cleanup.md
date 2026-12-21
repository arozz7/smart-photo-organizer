# Clean up ignored faces (phase 4 of the remove-non-faces plan)

One-off (and repeatable) removal of the data of already ignored faces, in Settings > Database Management.

## Changed
- `FaceRemovalRepository`: `countIgnoredBySource()` and `nextIgnoredIds(sources, afterId, limit)` (ignored, not removed, not a person's, not reference; a missing source counts as the owner's).
- `IgnoredFaceCleanupService` (new, dependencies injected): refuses with no source, while the re-check of ignored faces runs, or when already running; makes the backup first (`DatabaseBackup.createBefore`, which refuses without disk space), then removes in batches of 1,000 by id, yielding to the app between batches; `stop()` ends after the batch in progress. `IgnoredFaceCleanupDeps` wires it to the real repository, backup and app state.
- IPC `cleanup:preview`, `cleanup:start` (zod `.strict()`, sources `user` / `background_verification`; answers at once), `cleanup:stop`, `cleanup:status`. `db:startIgnoredRecheck` now refuses while the clean-up runs (the re-check walks faces by position).
- UI: `IgnoredFacesCleanupCard` (tick boxes with counts, confirmation naming the number, the backup and that it cannot be undone, progress, Stop, result) with `useIgnoredFaceCleanup` (polls the status once a second while running).
- README and user manual.

## Tests added
Service (backup first, only chosen sources, batches, backup failure removes nothing, re-check refusal, no source, stop, no double run, refused faces, progress), repository counts and paging, handlers (validation, answers at once, reasons), hook, card.

## Not done
- **Compact database** (VACUUM, to give the space back): deliberately left out of this step; it needs free space about the size of the library and blocks the app for minutes. To be decided separately.
- The real run on the production library is done by the owner, with the app's other jobs idle.
