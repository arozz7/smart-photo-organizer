# Face check suggests instead of ignoring; photo enhancement fixed (0.8.38)

Plan: `docs/plans/face-check-unscanned-queues-plan.md`, part A1.

## The face check no longer ignores faces
The vision model answered "not a face" for many plainly visible faces, and the app ignored them on its word.

| Case | Before | Now, after "not a face" |
|---|---|---|
| Uncertain detection (`suspect`) | ignored | stays uncertain, saved as a suggestion, not asked again |
| Face that matched nothing (`human`) | ignored | stays as it is, saved as a suggestion, marked as asked |

- Suggestions are rows in `face_flags` (kind `check_non_face`); no schema change. The list reads from those rows outward: on a copy of a 164,000-face library with 15,000 suggestions it takes about 65 to 85 ms, against 0.6 to 1 s when starting from every face.
- New third list: People > Edge Cases > Not a Face? > **Background check**. **Ignore** records the user's own ignore (with undo). **Keep** stops it being offered, and an uncertain face becomes a normal face.
- This list never hides faces from Review Needed. Opening it does not change what the other two lists hide.
- The low-score audit in Settings no longer marks faces the check already answered for, or faces the user kept.
- Splitting a box that holds several faces is unchanged: that path still replaces the box by itself.
- Faces ignored by earlier versions are **not** changed here (part A3).

## Separate settings
- Face verification and captions each have their own "when to run" choice and away time.
- The first start copies the single saved choice to both, so "Off" stays off.
- `backgroundai:*` requests now carry `job: 'captions' | 'faceCheck'`.
- The waiting count in Settings uses `face:getVerificationStatus`, which leaves out answered and given-up faces.

## Photo enhancement
- Cause: `basicsr` 1.4.2 imports `torchvision.transforms.functional_tensor`, which newer torchvision removed. The workaround had only survived in an unused backup file, and the failure was reported as a missing Torch.
- Fix: `facelib/basicsr_compat.py` provides the module before the libraries load; the real error is now logged.

## Removed
- `src/python/main_backup.py` (unused; removal approved by the owner) and its entry in the file-size baseline.
- `src/deprecated/workers/scanner.worker.ts` (parked when its library was dropped; removal approved by the owner) and the `src/deprecated` exclusion in `tsconfig.json`.

## Files
- New: `electron/data/repositories/CheckSuggestionRepository.ts`, `src/hooks/usePendingVerifications.ts`, `src/python/facelib/basicsr_compat.py`
- Changed: `BackgroundVerificationService`, `BackgroundAiPolicy(+Deps)`, `NonFaceSuggestionService`, `NonFaceDeps`, `FlagRepository`, `FaceRepository`, `verificationQueries`, `backgroundAiHandlers`, `main.ts`, `BackgroundAiCard`, `NonFaceSuggestions`, `SettingsModal`, `DatabaseManagementSection`, `useBackgroundAi`, `useNonFaceSuggestions`, `enhance.py`

## Tests added
Suggestions against a real library, the suggestion store, the split settings, the third list (service and screen), the waiting count, the audit, and a real import of the enhancement libraries.

## Assumptions and risks
- An uncertain face with a suggestion stays out of the views and automatic re-matching that already leave uncertain faces out, until the user keeps it. It still appears in Review Needed and grouping, as before.
- Photo enhancement was checked on CPU, also in the packaged engine; not on the graphics card. The first face restore downloads two helper models under the folder the app starts from.
