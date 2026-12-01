# Work that survives interruption (0.8.36)

**Branch:** `fix/safe-interruption`. Plan: `docs/plans/safe-interruption-and-dependency-alerts-plan.md`, Part A.

## Why
- The app did not exit when closed: two requests to the AI engine got the same random number, so one was never answered and its service never stopped.
- Faces were accepted without a check: one while its request was lost, one while the app was closing.
- Several background tasks marked work as done, or removed data, before the result was saved.

## The rule
A task stays pending until its result is saved. No answer from the engine means nothing is written. A real failure is counted and the item set aside, never treated as success. Changes to several rows are one transaction; files are written under a temporary name and renamed.

## Requests and quitting
- Sequential request numbers, matched by number only. Every request ends: answer, engine error, or `RequestNotAnswered` (shutdown, timeout, exited). A command that raises inside the engine is now answered with its request number (`ipc_replies.py`).
- Quit: services stop first, then the engine's input is closed so it finishes its command. After 15 s the app ends anyway and logs the stuck service.
- Service start delays and sleeps wake on stop. One running copy only. Interrupted "in progress" markers are cleared at start.
- Move Library is refused if a service does not stop.

## Background work
| Area | Now |
|---|---|
| Face check, orphan check | No answer: unchanged. Failed check: counted; after 3 the face stays unconfirmed and is not asked about again. Engine unable (no model, memory, GPU): wait 5 minutes, nothing counted. Photo unreachable: skipped until the next start. |
| Splitting a two-face box | One transaction; no change on a detector error. |
| Grouping | Failed batch stays queued; retried after 1 minute, after 3 failures every 30. |
| Duplicate check | Stays pending until finished; group and members saved together. |
| Photo analysis | `AnalysisResultSaver`: faces, photo values, tags and scan record in one transaction, before the result is reported. A late answer is still saved. Unsaved photos stay queued. |
| Clean rescan, rotate | Old faces are replaced only together with the new ones, names carried over in the same transaction. A rotation cut off is rescanned from the queue at the next start. |
| Age estimates | Cut off, engine unable or photo unreachable: nothing written. |
| Captions | Description and tags together. |
| Config, previews, search index, model downloads, AI runtime unpacking | Temporary name, then renamed. A short download is rejected. |

## File mappings
- Analysis persistence: `PythonAIProvider.handleMessage` -> `AnalysisResultSaver.ts`.
- Name transfer after a clean rescan: `PhotoService.analyzeImage` -> `faceIdentityTransfer.ts`, `FaceService`.
- Queue retry rules: `src/utils/scanRetry.ts`, `src/context/useScanRetry.ts`.
- New: `RequestNotAnswered.ts`, `Sleeper.ts`, `FailureCounter.ts`, `engineUnable.ts`, `PendingRescanRepository.ts`, `electron/lifecycle/`, `electron/infrastructure/atomicFile.ts`, `facelib/atomic_files.py`.

## Tests
Written for each item, including real in-memory database tests that force a write to fail and check nothing changed (`AnalysisResultSaver.test.ts`, `BackgroundVerificationSplit.test.ts`).

## Behaviour changes
- A face the background check rejects as not a face (including the original of a split) is now recorded as ignored by the check (`ignore_source = 'background_verification'`), not by the user. Faces rejected earlier keep the old label.
- Without a working vision model, suspect faces now stay unconfirmed instead of being accepted.
- No database migration: a face that could not be checked is a suspect face with 3 attempts.

## Assumptions and risks
- Engine errors are told apart from item errors by their text (`engineUnable.ts`). A new engine error that is not listed would count against the item.
- A rotated photo whose rescan always fails is queued again at every start.
- Adding a newer AI runtime over an existing one is still not a single step.
- Photos unreachable during a scan are still recorded as scan errors, as before.
