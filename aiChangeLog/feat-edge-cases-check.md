# Edge Cases simplification, phase 2: Check and the Ignored filter

Plan: `docs/plans/edge-cases-simplification-plan.md`.

## Behaviour
- **Not a Face?**, **Pictures?** and **Doubtful faces** are now one tab, **Check**, with a switch between *Unsure detections*, *Look like pictures* and *Doubtful, already named* (each with its count). The lists, their buttons and the Remove question are unchanged. The tab count is the sum, and shows a dash until the three counts are known.
- The notes under Review Needed ("faces are not shown here because...") now open Check on the right reason.
- **Set aside > Ignored** has a choice: all, ignored by you, ignored by the background check (each with a count). Faces ignored before the source was recorded count as yours.
- Fix: the Ignored list's first "Load More" fetched the first page again (the page was sent from 0 and read as 1); pages are now sent from 1.
- Texts that named the old tabs (settings cards, undo notes) now name the new places.

## Files
- New: `src/components/Check.tsx`.
- Changed: `EdgeCaseFilters.tsx` (filter `check` replaces `nonface`, `pictures`, `doubtful`; `onOpenCheck`), `useEdgeCaseSuggestions.ts` (`checkView`; each list loads only while its reason is open), `EdgeCaseSuggestionPanels.tsx`, `People.tsx`, `IgnoredFaces.tsx`, `useIgnoredFaces.ts` (source, counts, 1-based pages), `FaceRepository.getIgnoredFaces` (source filter and counts), `electron/ipc/removedFaceHandlers.ts` (`db:getIgnoredFaces` moved here from `dbHandlers.ts`, now validated with zod), the settings cards and list notes.
- Docs: README, `docs/guides/user_manual.md`.

## Tests
- New: `Check.test.tsx`, `useIgnoredFaces.test.tsx`; extended: `EdgeCaseSuggestionPanels.test.tsx`, `useEdgeCaseSuggestions.test.tsx`, `SetAside.test.tsx`, `removedFaceHandlers.test.ts`, `FaceRemovalRepository.test.ts`.

## Not in this phase
- The "whole group looks like non-faces" reason (junk groups) is the next step of phase 2.

## Part 2: Whole groups (junk groups)
- New Check reason **Whole groups**: the Review Needed groups where at least 80% of the faces look like non-faces (the owner can choose 50, 65, 80 or 100%). A face looks like a non-face when its detector score is under the Not a Face? cut-off, or the background check answered "not a face", or the model-and-detector likelihood reaches the owner's Not a Face? setting (70% by default) and the owner did not Keep it. Faces turned 45 degrees or more never count. Every face of a group is shown; **Ignore** acts at once (undo in Set aside > Ignored), **Remove: not a face** always asks first.
- On the owner's library at the time of writing, 80% listed about 990 of 12,900 groups (about 3,500 faces) and 50% about 1,700 groups (about 6,900 faces).
- A measurement made earlier in this work counted every `face_visibility` row (the model's score for each face it looked at) as "flagged"; that overstated the groups. The list uses the real "not a face" signals above.
- New: `electron/core/services/junkGroups.ts` (pure measure), `JunkGroupService.ts`, `JunkGroupDeps.ts`, `ClusterCacheDeps.ts` (the one remembered grouping, now shared with `aiHandlers.ts`), `electron/data/repositories/JunkFactsRepository.ts`, `electron/ipc/junkGroupHandlers.ts` (`junk:list`, zod-validated), `src/hooks/useJunkGroups.ts`, `src/components/JunkGroups.tsx`.
- Changed: `ClusterCache.groups()`, `NonFaceSuggestionService.minLogit()` (public), `ClusterRow`/`ClusterList` (naming handlers optional: no Name button and no person matching for lists that only review faces; the Ignored groups view no longer shows a Name button that did nothing), `Check.tsx`, `useEdgeCaseSuggestions.ts`, `EdgeCaseSuggestionPanels.tsx`.
- Tests: `junkGroups`, `JunkGroupService`, `JunkFactsRepository`, `junkGroupHandlers`, `clusterCache` (groups), `useJunkGroups`, `JunkGroups`, `Check`, `ClusterRowRemove`.
- Risk: the groups come from the remembered grouping, so faces added since may not be in any group until Review Needed groups again; faces that left Review Needed are dropped from the list.
