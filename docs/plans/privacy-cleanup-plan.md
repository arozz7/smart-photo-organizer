# Public repository clean-up (plan)

Status: **APPROVED 2026-11-29:** option A (fresh start), the removals in step 2 including the demo recordings, and stopping the tracking of model weights after the check. Each step marked "yes needed" is still asked for at that point. Done so far: this project's git email is the private address (step 0). Steps 2 and 3 are done on this machine: the clean tree (`aiChangeLog/chore-privacy-clean-tree.md`) and the backup. Step 4 has been tried once; that copy still held full project folder paths, found afterwards, so it must not be published. Step 4 is run again as the last local step before step 6, from the branch to be published (at present `fix/grouping-progress`, which holds all the work). Step 5 is prepared on this machine: eight parts with checksums, and a trial install from them matched the staged folder. The licence decision below is open. Nothing has been published.

**Since the audit (2026-11-29):** #103 and #104 are merged. The owner removed the `v0.8.1` release, to be published again from the new repository. The old repository is now private. Until the new repository publishes a runtime release, the app cannot download its AI runtime. This file names no private value; it names only files and counts.

## What the audit found

Read on 2026-11-29: 6,126 file versions across 498 commits (3,139 text versions searched), commit messages, 104 pull requests, 1 release, the test database and the demo pictures. Names and folder names were matched against the real library, read-only.

### Not found
- No access keys, tokens, passwords or private keys in the text searched. The only matches were placeholder and test values. GitHub reports no secret-scanning alerts.
- No person name, photo folder name or path in any commit message.
- The test database holds made-up data.
- The 24 name labels read from frames of the current demo pictures match no name in the library; the frames show a sample folder and stock-style photos.

### Found

| What | Where | Fix |
|---|---|---|
| Personal email as commit author | 398 of 498 commits (100 use GitHub's private address); local git still uses it | New history under the private address; change local git setting |
| Real people's names | 7 current files: `aiChangeLog/feat-profile-suggestions.md`, `docs/measurements/profile-matching.md` (with face counts), `docs/plans/profile-suggestions-plan.md`, `scripts/debug/calc_hash.cjs`, tests `EdgeCaseSuggestionPanels`, `PhotoDetail`, `PictureSuggestions` | Made-up names |
| Real photo folder names | 4 current files: `aiChangeLog/feat-scan-progress-total.md`, `aiChangeLog/fix-sharp-raw-and-breadcrumb.md`, tests `ScanEntertainmentWidget`, `utils/scanProgress` | Made-up folders |
| Windows user folder path | 5 current files: three under `docs/`, `scripts/debug/debug_db.cjs`, `src/python/debug_scan.py` | Placeholder or remove the script |
| Drive paths (mostly development and sample folders, some of the real library) | 40 current files, about half of them one-off scripts | Remove the one-off scripts (`unused-code-sweep.md` group G), use made-up paths in the rest |
| Crop of a real photo | `public/uploaded_image_*.png`: not referenced by the app, copied into builds, and in the tree the v0.8.1 release was built from | Remove; do not republish the old installer |
| App screenshot with a stock photo | `src/python/debug_diagnosis.jpg` | Remove |
| Drive paths in pull request text | #70, #71 | Stays only in the private archive |

### Not checked
- Whether anyone else holds a copy (clone, web archive, search index). Removing it here cannot recall copies.
- The inside of the published release files. The v0.8.1 installer very likely holds the photo crop (inferred from its source tree). In a sample of the AI runtime installed on this machine, compiled files carry the build machine's project folder path; no Windows user folder path was seen in the sample or in its text files. A full check is a step below.
- Text inside the older, already removed recordings (two show file dialogs).
- Names of people who are not in the library today, and one-word folder names outside paths.

## Approach

**Rewriting history in the current repository is not enough.** GitHub keeps every pull request's commits reachable after a force push. So:

1. Create a **new** repository with clean history.
2. **Rename the old one** to `smart-photo-organizer-archive` and make it **private**. Nothing is deleted and this can be undone.
3. Give the new repository the original name.

### History in the new repository (A chosen)
- **A. Fresh start (recommended).** One commit made from the cleaned tree. Only one tree has to be checked, and the download shrinks a lot. The full history, pull requests and tags stay in the private archive; the public one loses them.
- **B. Filtered history.** Keep the commits and rewrite them with `git-filter-repo` (a new tool, installed in its own environment): replace names and paths, drop files, map the email. Keeps the story, but a replacement across 6,126 file versions can only remove what the search knows to look for.

## Steps

Each step marked **(yes needed)** is destructive, outward-facing or a settings change, and is asked for again at that point.

0. **Stop adding to it (yes needed).** Set this repository's `user.email` to the GitHub private address. In GitHub's email settings, turn on "keep my email private" (owner). Also turn on "block pushes that expose my email".
1. **Settle open work.** The runtime address and download fixes (`fix/runtime-download-address`) go into the new tree only; they are not pushed to the old repository. The design and plan documents are committed on this machine only and first published in the new repository.
2. **Clean the tree** (one normal branch, `verify.ps1`):
   - made-up names, folders and paths in docs and tests;
   - remove the photo crop, the debug screenshot, the one-off scripts and the demo recordings (about 200 MB, replaced after the new design; their README links go with them);
   - stop tracking the model weights (about 610 MB in 4 large files), after confirming the app downloads them itself;
   - add a check to `verify.ps1` that fails on keys, email addresses and user folder paths (tests first). A second, local-only script compares files with the library's names and is run before publishing.
3. **Back up.** A bundle of all branches and tags, plus the large files, in a folder outside the project.
4. **Build the new history** in a separate folder. Re-run the audit there. **Gate: no finding of any kind** apart from listed placeholders, and every commit under the private address.
   - Listed placeholders (the first audit's wider patterns report them; none is private): `your-secret-key` in `docs/guides/debug-api.md`, `test-secret-key` in `tests/python/unit/test_api.py`, the four TensorRT version numbers in `src/python/requirements-runtime.txt` that look like a network address, and made-up paths such as `D:\Photos` and `C:\Users\me`.
   - Pictures are not covered by any text check. Open each one in the tree. The two README screenshots in `docs/assets/` show pictures from the sample folders (confirmed by the owner, 2026-11-29); they stay until the README is redone (UI plan, slice 9).
5. **Prepare the runtime release** from `build-temp/runtime-staging` (about 18 GB), the only complete local copy of the released runtime content that was found (the installed runtime on this machine is a fallback; some pinned packages are not in it). First copy it somewhere safe: `npm run build:runtime` deletes it before collecting files again. Check it for personal data, leave out the duplicate `model.safetensors`, zip it into 1.5 GB parts (the build script needs an option to zip without collecting again), record checksums, and try an install from the parts. No installer is republished with it.
   - **Names the app expects:** `ai-runtime-win-x64.zip.001`, `.002` and so on (three digits, no gap), each 1.5 GB at most. The app fetches parts in order until one fails.
   - **Licence gate (before any upload):** check that SAM 3's licence allows republishing its weights, as the README requires. If it does not, stop and decide how users get them.
   - **Status (2026-12-01):** the second face model is removed from the app and the runtime (no licence statement was found for its weights). The runtime is packed again without it, in `release/0.8.46/` (eight parts, a copy of the SAM 3 licence inside, checksums beside them). A trial install from those parts matched the staged files exactly, and the SAM 3 settings and processor load from the installed folder. SAM 3 stays; the release notes must mention its licence. Nothing is uploaded yet.
6. **Publish (yes needed for each):**
   - create the new repository under a temporary name, private; push;
   - recreate the `MainRules` rule (no deletion, no force push, pull request required on `main`), description and licence;
   - upload the runtime parts to a `v0.8.1` release. The tag points at the new single commit (today's code, not the 0.8.1 source); the release notes say so. The tag and file names must stay exactly as they are: the app's runtime address is pinned to them;
   - rename the old repository (already private) to the archive name;
   - rename the new one to `smart-photo-organizer` and make it public;
   - check without signing in: clone, and the first runtime part's address.
7. **Switch this machine.** Move the old `.git` folder aside (kept, not deleted) and put the new one in its place, so no old branch can be pushed to the new repository. These live in `.git` and do not carry over: the user name and private email, large-file setup and its four hooks, one local exclude entry, and one stash (it stays in the old folder). Update notes and memory.

Known break, with either history option: the new repository has no old pull requests. The project's files hold no links to them, but about 14 mentions by number will point only into the private archive.

Rollback: nothing outside changes before step 6, and the renames can be reversed.

## Found on the way (fixed separately)
The app asked for the AI runtime in a release matching its own version, which does not exist. Fixed on its own branch (`fix/runtime-download-address`): one pinned address, the `v0.8.1` release.
