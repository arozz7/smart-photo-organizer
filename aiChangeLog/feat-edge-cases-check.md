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
