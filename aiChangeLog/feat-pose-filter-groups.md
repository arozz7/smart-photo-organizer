# Feature: the Pose buttons filter the groups in Review Needed

Plan: `docs/plans/pose-filter-for-groups-plan.md` (approved 2026-12-06; Accept stays available under Profile, decided by the owner).

- **Problem:** the Pose buttons (All Poses, Frontal, Profile) filtered only the Single Faces list; groups ignored them.
- **Now:** a group shows only the faces of the chosen turn ("N of M faces"); a group left with none is hidden. Select, Accept, Name, Ignore and the keyboard keys act on the faces shown. Changing the choice clears the selection. The suggested name still comes from the whole group, so Accept is available under Profile.
- **Files:** new `src/utils/poseFilter.ts` (thresholds shared with `usePoseFilter`, `filterGroupsByPose`), `src/hooks/useGroupPoseFilter.ts`, `electron/ipc/faceYawHandlers.ts` (`faces:getYaws`, zod `.strict()`, at most 20,000 ids, read only) and `FaceRepository.getYawsByIds` (one JSON parameter, no SQLite variable limit); changed `usePoseFilter`, `ClusterList` (keeps the original position and size), `ClusterRow` (suggestion from all faces, "N of M"), `People.tsx`, `main.ts`; manual section "Pose buttons".
- **Tests:** `poseFilter.test.ts`, `useGroupPoseFilter.test.tsx`, `faceYawHandlers.test.ts`.
- **Risks:** a group scrolled to with a hidden neighbour keeps its original keyboard position, so the arrow keys can land on a hidden group (nothing happens); the yaw read is once per mode use and not timed on a very large page (the groups shown are at most 100).

## Fix 2026-12-06: the group area flashed when Frontal or Profile was chosen (0.8.55)
- **Cause:** the narrowed face list of a group was a new array on every update. A row reloads its faces when its list changes, then reports its suggestion, which updates the groups, which made new lists again: an endless reload loop (not seen under All Poses, where the lists are the original arrays).
- **Fix:** `useGroupPoseFilter` keeps the earlier list whenever its contents are the same. Test: "keeps the same face lists when the groups are only updated".
