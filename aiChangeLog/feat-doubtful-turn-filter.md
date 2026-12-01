# Doubtful faces: head-turn filter, and the index banner (0.8.33)

**Branch:** `feature/pictures-suggestions`.

## Why
- The Doubtful faces list showed mostly side profiles: the vision check reads many correctly assigned profiles as "no clear face". On the 347 faces scored so far, 29 of the 226 faces turned 60 degrees or more score 3 or higher; none of the 14 faces turned under 30 degrees do (a skewed sample, to be checked once the full check has run).
- After ignoring an assigned but unconfirmed face, People showed "Face Index Needs Update". The counter behind it was raised for every ignored face that had a person, including unconfirmed re-matches, which are not in the search index; the background sync sees no change for those, so it never reset the counter.

## Files modified
- `electron/data/repositories/DoubtfulFaceRepository.ts`: `TurnFilter` (`frontal` under 45 degrees or no angle, `turned` 45 or more, `all`); `countAtLeast`, `peopleAtLeast`, `list` take it.
- `electron/core/services/DoubtfulFaceService.ts`, `DoubtfulFaceDeps.ts`: `getTurn`/`setTurn` (saved in app state, default `frontal`); the overview carries `turn`.
- `electron/ipc/doubtfulHandlers.ts`: `doubtful:setTurn` (Zod enum).
- `src/hooks/useDoubtfulFaces.ts`, `src/components/DoubtfulFaces.tsx`: "Head turn" selector.
- `electron/data/repositories/FaceRepository.ts`: `countInSearchIndex(ids)`, the same rule as `getNamedFaceDescriptors`.
- `electron/ipc/dbHandlers.ts`: ignore, delete and unassign raise the "index needs update" counter only for faces the index holds.

## Behavior changes
- The list opens on faces facing the camera; "45 or more (profiles)" and "All" are one choice away. Nothing is hidden for good.
- Ignoring or unassigning an unconfirmed re-match no longer shows the rebuild banner. The index itself is rebuilt automatically in the background when the set of named faces changes.

## Tests added (written first)
Repository (turn filter, counts), service (turn choice), handler (`setTurn`), hook, component, and `FaceRepository.countInSearchIndex`.

## Assumptions and risks
- 45 degrees is a first guess; adjust after the full check has scored the pool.
- The Doubtful actions themselves do not raise the old counter (the background sync covers them).
