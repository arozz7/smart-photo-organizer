# Clean tree for the new repository (privacy clean-up, step 2)

Plan: `docs/plans/privacy-cleanup-plan.md`.

## Changes
- Real people's names, photo folder names, drive paths of the real library and user folder paths in documents and tests replaced with made-up ones.
- Removed (approved): the one-off debug and repair scripts in `scripts/` and `scripts/debug/`, `src/python/debug_scan.py`, a debug screenshot, an unused image cut from a photo, and the five demo recordings with their README links.
- The four model weight files (about 610 MB) are no longer tracked; they stay on disk and are ignored. The packaged app never shipped them: it looks in the AI runtime's models folder, then beside its code, and downloads what is missing.
- New check, first step of `scripts/dev/verify.ps1`: `scripts/dev/check-privacy.cjs` fails on keys, email addresses and Windows user folder paths. It cannot know names, so those are compared with the library by a script kept outside the repository.

## Tests added
`tests/backend/unit/checkPrivacy.test.ts`: each kind of value, the placeholders that pass, and which files are read.

## Risks
- Switching on this machine to a branch that still tracks the weights, and back, removes them from the folder. They can be downloaded again from the app (Manage Models).
- The README has no demo pictures until they are made again after the new design.

## Added later: project folder paths
Older documents linked to source files by the full folder path of the development machine. The earlier searches
did not match it. The 164 links and commands in 23 documents are now relative to the project. Some of those links
point to files that have since moved or been removed, as they did before.
