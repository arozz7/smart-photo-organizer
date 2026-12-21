# Fix: Review Needed no longer waits for the ungroupable-faces search

- **Measured (log, 2026-12-06):** on a second open the grouping answered in 2.6 s (saved answer), but `ai:findUngroupableFaces` took 30 s, and `usePeopleCluster` waited for it before ending the loading state: the groups sat behind the spinner for about 30 s on every open.
- **Now:** the groups are shown as soon as they arrive; the ungroupable list fills when its search answers (`usePeopleCluster.ts`). A failed search only logs a warning, as before.
- **Test:** `usePeopleCluster.test.ts` (groups shown and loading over while the search is still pending; the late answer is still used).
- **Not changed (open):** the search still occupies the single-threaded engine for about 30 s, so name matching for the visible groups can queue behind it. Next step if it is still felt: save its answer like the grouping.
