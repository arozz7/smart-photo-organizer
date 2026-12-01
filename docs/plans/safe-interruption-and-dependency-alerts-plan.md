# Plan: work that survives interruption, and the dependency alerts

**Status:** approved 2026-11-29 with the recommended answers to all four decisions. Two separate pull requests: Part A first (it protects library data), then Part B.

**Progress (2026-11-29):** Phases A1 and A2 are implemented ([change log](../../aiChangeLog/fix-safe-interruption.md)) and 0.8.36 is built. Decision 1 needed no migration. Decision 4: one face reset after a backup, and the check rejected it again on its next run; the other had since been ignored by the orphan check. Both wait until the face check's judgement is fixed (a separate, older problem). Part B has not started.

## Part A: shutdown and all-or-nothing background work (0.8.36)

### The rule every unit of work follows
1. A task stays **pending** until its result is saved. "Done" is written in the same database transaction as the result.
2. **No real answer, no change.** App closing, engine stopped or timed out: nothing is written, and the task is picked up again.
3. A **real failure** (the engine looked and could not do it) is counted; after a limit the item is set aside with a reason, never silently treated as success.
4. Changes to several rows happen in **one transaction**; nothing is deleted before its replacement is saved.
5. Files are written to a temporary name, then renamed.
6. "In progress" markers left by a previous run are cleared at start-up.

Database transactions here are synchronous, so the quit deadline below cannot cut one in half.

### Phase A1: requests and quitting (approved 2026-11-29)
| Task | Test written first |
|---|---|
| Sequential request ids; match replies by request id only | two requests never share an id |
| Every request ends: answer, timeout, or a typed `RequestNotAnswered` (shutdown, timeout, engine exited); requests after the engine stopped are rejected at once; `start()` clears the stopped state (Move Library restarts services) | forced duplicate id; request after stop |
| Quit order: stop taking work, wait for current units to save, then close the engine's input so it finishes its command and exits; kill after a few seconds | order of calls with fake services |
| 15 s overall deadline, logging each service that did not stop | a service that never resolves |
| `stop()` resolves even before the start delay ends; sleeps wake on stop; verification `stop()` returns a promise | bucketing, propagation, duplicate check, verification |
| One running copy only; a second launch shows the first, creating a window if needed | second-instance handler |

### Phase A2: places that break the rule today
Found by reading the code; each gets a failing test before the fix.

| # | Today | Fix |
|---|---|---|
| 1 | **Clean rescan** deletes all of a photo's faces (names, ignored marks) before scanning. Interrupted: gone. Name recovery also appears to run before the new faces are saved. | Scan first; replace faces and carry names over in one transaction |
| 2 | Face check with **no answer** counts as "real face" | Leave it pending |
| 3 | Orphan face check with no answer is marked **checked** | Leave it pending |
| 4 | **Splitting** a two-face box rejects the original before saving the new ones, and rejects it on a detector error | One transaction; no change on error |
| 5 | **Grouping** that fails marks the whole batch as handled | Leave it queued, with a retry delay |
| 6 | **Duplicate check** clears its pending flag before working; an error reply while hashing marks photos unreadable | Clear only after success |
| 7 | A photo whose analysis stops with the engine **leaves the scan queue**; a failed face save is recorded as success | Keep it queued; record the failure |
| 8 | **Age backfill** saves an interrupted face as failed for good | Leave it pending |
| 9 | `scan_in_progress` is never reset: a quit during a scan would pause all background work | Reset markers at start-up |
| 10 | **Captions** save description and tags separately | One transaction |
| 11 | `config.json`, preview images and the face search index are written in place | Temporary file and rename (the index part is Python: rebuild the engine) |

Already follows the rule: the re-match, the index sync and the three vision checks.

### Phase A3: repair and release
- One-off, with the app closed and after a backup: put the two faces accepted without a check on 2026-11-29 back to "to be checked". Not shipped as a migration.
- `aiChangeLog/`, README, `verify.ps1`, engine rebuild, build 0.8.36.

## Part B: the 17 dependency alerts
All are Python packages in `src/python/requirements-runtime.txt`. The JavaScript packages have none.

| Package | Alerts | Fixed from | Note |
|---|---|---|---|
| torch 2.5.1 | 10 (1 critical, 1 high) | 2.13.0 clears all ten | Large change, see below |
| fsspec | 1 high | 2026.6.0 | |
| filelock | 4 medium | 4.2.1 | New major version |
| accelerate | 1 medium | no fixed version listed | |
| basicsr 1.4.2 | 1 medium | no fixed version listed | Latest release as far as known; to confirm |

The app's own code calls neither `torch.load` nor `fsspec`; libraries it uses load model files the app downloads.

1. **Check** (no change to the project): wheels for Windows, Python 3.12 and a newer CUDA index (the current cu121 index is not expected to have them); compatibility of torchvision, torchaudio, triton-windows, bitsandbytes, sam3, the pinned transformers commit, basicsr, realesrgan and gfpgan; the GPU driver.
2. **Trial** in a new, separate virtual environment (the current one is not touched): load every model, run detection, captions, face checks, enhancement and segmentation. Downloads several GB.
3. **Decide** from the results; then pins, runtime rebuild (over 10 GB, never yet built from a clean environment), update of the installed runtime, GPU testing.
4. **No-fix alerts:** show how each could be reached; the owner decides whether to dismiss with a reason, replace, or keep open. Nothing is dismissed without that decision.

## Decisions needed
1. A face that fails a real check 3 times: mark **"could not check"** (neither accepted nor ignored; needs a small migration). Recommended.
2. Merge PR #100 before Part A, so Part A branches from `main`. Recommended.
3. Part B: run the check and trial now, or after Part A.
4. Reset the two wrongly accepted faces.
