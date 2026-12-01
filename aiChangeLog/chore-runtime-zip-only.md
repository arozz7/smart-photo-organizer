# Packing the AI runtime without collecting it again

Part of step 5 of `docs/plans/privacy-cleanup-plan.md`.

## Changes
- `scripts/build-runtime.js --zip-only` packs the folder collected last time and leaves it as it is. Without the option it collects and packs as before.
- Moved the zip and split code from `scripts/build-runtime.js` to `scripts/lib/runtime-archive.cjs`. Removed the DLL copy code, which nothing called.
- Packing now:
  - leaves out `__pycache__` folders and the duplicate `model.safetensors`;
  - puts the SAM 3 licence beside its weights (`models/SAM3-LICENSE.txt`), as that licence requires, and stops if there is none;
  - stops if the output folder already holds an archive of the same name, so old parts are never joined to new ones;
  - writes `ai-runtime-win-x64.zip.sha256` for the zip and every part;
  - fails with a non-zero exit code instead of only printing the error.
- New `scripts/clean_onnx_metadata.py`. Packing stops when an `.onnx` file holds a key, an email address or a user folder path.

## Why the cleaner
The exported face model carried the notes of the exporting tool, including the account name and folder paths of the machine that ran it. The cleaner removes the notes. The cleaned model gave identical output to the original on the same inputs, and its weights file is unchanged.

## Result
The staged runtime packed into eight parts. A trial install through the app's own download and unpack code, from files served on the same machine, gave the same files as the staged folder (17,532 compared by content) plus the SAM 3 licence. Not tried against a published release.

## Tests
- `tests/backend/unit/runtimeArchive.test.ts`
- `tests/python/unit/test_clean_onnx_metadata.py`
