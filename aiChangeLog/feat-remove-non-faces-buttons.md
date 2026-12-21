# Remove: not a face, buttons (phase 3 of the remove-non-faces plan)

The remove function from phase 2 (`faces:remove`) can now be used. Nothing is removed without a question that names the number of faces and says it cannot be undone.

## Changed
- `src/utils/removeFaces.ts` (new): one call for all places; splits into 5,000-face calls (the main process refuses more), stops at the first failure, builds the toast text.
- **Review Needed:** `usePeopleCluster.handleRemoveFaces` (asks through the existing confirm dialog); a bin button on each group (`ClusterRow`, only where a list passes `handleRemoveGroup`; not in Discoveries), **Remove Selected** in the toolbar, **Remove** in the selection bar.
- **Edge Cases:** `removeSelected` in `useNonFaceSuggestions`, `usePictureSuggestions` (Review Needed list only; the assigned list has no Remove) and `useDoubtfulFaces` (first `doubtful:ignore`, which takes the face out of its person and keeps the search index right, then `faces:remove` on exactly the faces that were taken out; if the removal then fails the faces stay ignored and can be undone).
- `src/components/RemoveFacesButton.tsx` (new): the button of the three tabs with its confirmation (`ConfirmationModal`).
- README and user manual: new "Remove: not a face" section.

## Tests added
`usePeopleClusterRemove.test.ts` (asks first, removes and updates the groups, 5,000 cap, failure keeps the list), `removeSelectedFaces.test.tsx` (the three hooks, including order for Doubtful and no removal when taking the faces out of their person fails), `RemoveFacesButton.test.tsx`, a test per panel, `ClusterRowRemove.test.tsx`.

## Risks
- Removing is irreversible by design; the question and the Ignore alternative are the protection. The Removed list (phase 5) will show what was removed, but cannot bring back a description (Restore queues a rescan of the photo).
- Not yet done: the one-off clean-up of the 47,884 ignored faces (phase 4).
