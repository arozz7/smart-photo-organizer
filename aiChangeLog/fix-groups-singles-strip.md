# Review > Groups: leftover single-faces strip removed

- Removed the old "Single Faces (100)" strip and its "Check all singles" button from `src/views/People.tsx`; the Single faces view in Review covers it.
- Removed the now unused `singles` grid size from `usePeopleGridSize` and unused imports.
- Behaviour: Groups shows only groups; the "View N single faces" link opens Single faces.
