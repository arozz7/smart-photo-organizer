# Edge Cases simplification, phase 1: Set aside

Plan: `docs/plans/edge-cases-simplification-plan.md`.

## Behaviour
- The Edge Cases tabs **Ignored** and **Removed** are now one tab, **Set aside**, with a switch between *Ignored* and *Removed* (each with its count).
- Both lists load when the tab opens; the tab's count is their sum and shows a dash until both are known.
- "Review ignored faces" on the all-sorted screen opens Set aside.

## Files
- New: `src/components/SetAside.tsx` (the switch), `src/components/IgnoredFaces.tsx` (moved the Ignored panel out of `src/views/People.tsx`, no logic change; the overlay button uses theme tokens).
- Changed: `EdgeCaseFilters.tsx` (filter `setaside` replaces `ignored` and `removed`), `useEdgeCaseSuggestions.ts` (`setAsideView`, Removed loads with the tab), `EdgeCaseSuggestionPanels.tsx` (no Removed branch), `People.tsx` (1294 -> 1221 lines).
- Docs: README, `docs/guides/user_manual.md`.

## Tests
- New `tests/frontend/unit/components/SetAside.test.tsx` (switch, dash, panel actions of IgnoredFaces); `EdgeCaseSuggestionPanels.test.tsx` updated (Set aside tab, no Ignored/Removed tabs, dash).

## Assumptions and risks
- The Ignored list has no filter by who ignored the face (the data call has none); the plan's "ignored by the background check" filter is left for later.
