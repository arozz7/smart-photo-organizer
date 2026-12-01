# AI runtime download address and restart (0.8.41)

## Problem
- The app built the runtime's download address from its own version. Only the `v0.8.1` release ever held runtime files, so every later build asked for files that did not exist.
- The engine carried three more built-in addresses, one of them not a valid release address.
- After a runtime install, **Restart now** did nothing: no handler existed for it.

## Behaviour
- One pinned address, in `electron/core/services/aiRuntimeAddress.ts` (release `v0.8.1`). A saved own address still wins; a blank one is ignored.
- The engine downloads only from the address the app gives it. Without one the download fails with a message.
- **Edit Link** starts empty when no own address is saved, so pressing Save no longer stores the built-in address and keeps it after it changes. An address stored that way earlier stays until the field is emptied.
- **Restart now** quits through the normal shutdown, then starts the app again.

## Needs
The download works only while a public `v0.8.1` release holds the `ai-runtime-win-x64.zip.*` parts. On 2026-11-29 the repository was private and listed no releases; publishing them again is step 6 of `docs/plans/privacy-cleanup-plan.md`.

## Files
- New: `electron/core/services/aiRuntimeAddress.ts`
- Changed: `electron/ipc/aiHandlers.ts`, `electron/ipc/appHandlers.ts`, `src/components/ModelDownloader.tsx`, `src/python/commands/utilities.py`, `src/python/facelib/utils.py` (needs the engine rebuilt), README release steps

## Tests added
The address the handlers send, the restart handler, the link editor, and the engine's download and status card with and without an address.

## Not covered
- No real download or restart was tried in the app.
- The unused `health_check` engine command still holds an old address; it goes with the unused-code removal.

## Download failures (0.8.42)

### Problem
Any failure while fetching a part was read as "there are no more parts". A dropped connection left an incomplete archive, which then failed while unpacking with an unhelpful message. A failure on the first part was read as "this is a single file".

### Behaviour
- Only "not found" ends the list of parts (or, on the first part, means a single file).
- Any other failure stops the download with a message naming the part. Nothing is unpacked, and the parts already fetched are removed.
- A host that answers something other than "not found" for a missing file now fails the download.

### Files
- New: `src/python/facelib/runtime_download.py`; moved the part download out of `src/python/commands/utilities.py` (engine rebuild needed)

### Tests added
`tests/python/unit/test_runtime_download.py`: joining, a failing first or later part, the single-file case, files left by an earlier attempt, and the reported result.

### Not covered
- Not tried against a real release. A part missing from the middle of a release still shows up only when unpacking.
- There is still no resume: a retry downloads all parts again.
