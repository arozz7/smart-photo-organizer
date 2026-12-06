# Fix: the Turned faces tab showed 0 before it was opened

- **Cause:** its search for a likely person is heavy, so it starts only when the tab is opened (by design). Until then the count was 0, which read as "nothing found". It is not a bug in the search.
- **Fix:** the tab shows a dash until the search is ready, then the real number. Test in `EdgeCaseSuggestionPanels.test.tsx`; one line in the user manual.
- **Pose filter (found while checking the Review Needed plan):** the Pose buttons (All, Frontal, Profile) only filter the Single Faces list, not the groups, so opening it on Frontal would not help the groups. Not changed; see `docs/plans/review-needed-unchecked-faces-plan.md`.
