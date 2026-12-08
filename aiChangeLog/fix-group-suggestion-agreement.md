# Fix: a group is named only when its faces agree; groups hold at most 30 faces

Plan agreed with the owner 2026-12-06 (after a screenshot of a 74-face group of food, hands and backs of heads offered an Accept button for a named person).

- **Cause (measured, read only):** the live fallback in `ClusterRow` matched only the first 5 forward-facing faces and named the group after the best of them (any one match above 0.6 sufficed); the stored-match rule named a group from a single face. Stored matches named only 11 of 9,022 groups; their median distance is 0.81 (near chance). Group size was capped at 200 (the engine's largest group: 126; 8 groups of 50 or more).
- **Now:** `agreedPerson` (`electron/core/services/suggestionAgreement.ts`): the group is named only when at least 3 faces (or all of a smaller sample) and at least half of those checked agree. Live matching checks up to 20 faces spread over the group and counts only matches above 0.6 similarity; the stored-match path and the main-process centroid sample (`spreadSample`, was the first 20) follow the same spread/agreement idea. The row shows "(N of M faces checked match)". Group limit 200 to 30 (`REVIEW_GROUP_MAX_SIZE`); the grouping is recomputed once because the setting is part of the saved answer's key (takes minutes). No engine change.
- **Tests:** `suggestionAgreement.test.ts` (new), `clusterSuggestion.test.ts` (stored and live).
- **Risks:** fewer groups carry a name (intended); small groups need every face to agree. Groups of 31 to 126 faces are split into pieces, so Review Needed shows more rows.
