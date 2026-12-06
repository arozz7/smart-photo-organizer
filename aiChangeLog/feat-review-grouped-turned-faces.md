# Review the turned faces the grouping pass confirmed

Plan: `docs/plans/turned-grouped-faces-review-plan.md` (approved 2026-12-06).

- **Edge Cases > Doubtful faces > Head turn** has a fourth choice, "Turned, assigned by grouping (review)": faces assigned by the grouping pass (`assignment_source = 'auto_suggestion'`) that are turned 45 degrees or more, 759 faces over 25 people on the production library. The three actions (Keep, Back to suggestions, Not a face) and Undo work as before.
- **Deviation from the plan:** a fourth head-turn choice instead of a separate "How it was assigned" select (same result, one control fewer), and **no doubt level** while it is on. The plan assumed the lowest level would show all 759; measured, the model scored them low (median 0.3), so level 1 shows only 223. The list uses `NO_CUTOFF` (below every score) for this choice; the level select is hidden and a note says what the list is.
- Code: `TurnFilter` gets `'grouped-turned'` (`DoubtfulFaceRepository`, `useDoubtfulFaces`); `DoubtfulFaceService.cutoff()` returns `NO_CUTOFF` for it (list, overview counts, people and the three actions); the `doubtful:setTurn` schema accepts it; `DoubtfulFaces` hides the level and shows the note and "N faces to review".
- Measured read-only on the library: counts 234 ms, people 107 ms, page 228 ms; the page refreshes every 30 s while the tab is open.

Tests: repository (3), service (4), handlers (1), component (3).
Not changed: the 1,862 profile-match faces and other turned assignments; the model judges whether a clear face is visible, not whose it is.

Docs: README (Doubtful faces, Queues page: Background work card, Pause button, faster close) and `docs/guides/user_manual.md` updated; the rule is now to update both with every visible change.
