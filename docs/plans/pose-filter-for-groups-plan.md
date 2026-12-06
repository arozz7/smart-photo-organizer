# Plan: the Pose buttons filter the groups in Review Needed

**Status:** PROPOSED 2026-12-06, waiting for approval. No code is written before it is approved.

## 1. Problem
On People > Review Needed the buttons **All Poses / Frontal (up to 30 degrees) / Profile (over 45 degrees)** filter only the **Single Faces** list (`People.tsx`, `filterByPose(visibleSingleFaces)`). The groups ignore them. A group of 126 mostly turned faces (ears, backs of heads) therefore cannot be set aside, and the button looks broken. (Found 2026-12-06; see `review-needed-unchecked-faces-plan.md`, section 9.)

## 2. What exists
- A group is a list of face ids (`clusters: number[][]`); `ClusterRow` loads the faces of up to 150 ids when it scrolls into view and shows "N faces".
- The main process already knows every unassigned face's yaw (`FaceRepository.getUnassignedYaws()`, used for the suggestion rule). The renderer knows a face's `pose_yaw` only after `ClusterRow` has loaded it.
- `usePoseFilter` is a small hook (`all | frontal | profile`; frontal is 30 degrees or less, profile over 45; the 30 to 45 band appears only under All).

## 3. Proposed behaviour
- With **Frontal** or **Profile** chosen, each group shows only its faces of that pose; its count reads "N of M faces"; a group with none left is hidden; the header's "Showing N groups" counts what is shown.
- **Select group, Accept, Ignore and Name act on the faces shown**, not on hidden ones (so Frontal + Accept never names a turned face unseen). The number of faces affected is in the button text/toast as it is today.
- **All Poses** is the default and behaves as now. (Opening on Frontal is not proposed: it would hide faces from a list whose purpose is to review them all.)
- No change to the database, to grouping or to suggestions.

## 4. Design (modular)
- **Pure function** `filterGroupsByPose(groups, yawOf, mode)` in `src/utils/` (the same thresholds as `usePoseFilter`, which is changed to export them, so singles and groups cannot drift). Returns the groups with `faceIds` narrowed and the original size.
- **Yaw source:** one new read-only IPC `faces:getYaws` (zod `.strict()`, ids capped, parameterised) returning `{id: yaw}` for a list of ids, called once per displayed page of groups and cached in a hook (`useFaceYaws`). This avoids loading 100k faces, and is timed on the real library before use (lesson from the 0.8.50 lag; expected a few ms for a few thousand ids).
- **Wiring:** `People.tsx` is already large (see CLAUDE.md size limits): the new logic goes in a hook `useGroupPoseFilter` and the existing `usePoseFilter`; `People.tsx` only passes the filtered groups to `ClusterList` and the shown counts to the toolbar.

## 5. Tests first
1. `filterGroupsByPose`: all keeps everything; frontal keeps 30 or less; profile keeps over 45; unknown yaw counts as frontal (as `usePoseFilter` does); groups emptied are dropped; the original size is kept for "N of M".
2. IPC handler: invalid ids rejected (not integers, too many); returns yaws only for known ids.
3. Hook: requests yaws once per page of groups, reuses the cache, and reruns the filter when the mode changes (fake IPC, no network).
4. Component: with Frontal on, a group row shows "N of M faces"; Accept names exactly the shown faces.

## 6. Documentation
README and `docs/guides/user_manual.md` (Review Needed section: what the Pose buttons do and that they filter groups and single faces), change log `aiChangeLog/feat-pose-filter-groups.md`.

## 7. Risks and open points
- A group's suggestion was computed from its own forward-facing faces; narrowing a group to Profile changes what "Accept" means (the person was suggested by the frontal members). Proposed: with Profile on, a group's suggestion badge and Accept stay visible but the toast says how many turned faces were named, and Undo exists as today. Alternative: hide Accept under Profile. **Decision for the owner.**
- Virtualised list: row heights change when a group shrinks; check the scroll position does not jump.
- Cost: low (one small read per page).

## 8. Decisions needed
1. Approve the plan.
2. Accept under Profile: allowed with a clear toast (proposed), or hidden.
