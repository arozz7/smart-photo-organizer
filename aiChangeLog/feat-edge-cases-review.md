# Edge Cases simplification, phase 3: Review (and the three-tab bar)

## What changed for the user
- Edge Cases now has three tabs: **Review**, **Check** and **Set aside**. The old Review Needed, Ungroupable, Background and Turned faces tabs are
  one tab with a switch: **Groups** | **Single faces** | **Turned faces**.
- **Single faces** is one list of the faces without a group: the faces the background check marks (labelled *likely background*, first) and the
  faces the grouping left alone. Select faces to **Name** or **Ignore** them. **Ignore all likely background faces (N)** shows N and a few of
  them, asks first, and ignores them in batches; Set aside > Ignored brings them back.
- Check says how many faces Review leaves out while they are listed there (this replaces the two banners above the tabs).
- **Settings > Person Identification > Ignore likely background faces automatically**, off by default: after a scan, while nothing else works, the
  same check with the same thresholds ignores the marked faces. These faces are recorded with the source `background_verification`, so Set aside >
  Ignored shows them as ignored by the background check. No new database value was needed (the column already allows it).
- The *Find profile views* button on a person's page opens Review > Turned faces for that person.

## Files
- New: `src/components/Review.tsx`, `SingleFaces.tsx`, `src/hooks/useSingleFaces.ts`, `electron/core/services/BackgroundFaceIgnoreService.ts`,
  `BackgroundFaceIgnoreDeps.ts`.
- Changed: `EdgeCaseFilters.tsx` (three tabs, banners removed, unused colours removed), `Check.tsx` (note), `EdgeCaseSuggestionPanels.tsx`,
  `useEdgeCaseSuggestions.ts` (`reviewView`), `useBackgroundFaces.ts` (only the check and `dropCandidates`; its own selection, ignore and naming
  moved to `useSingleFaces`), `edgeCaseIntent.ts`, `People.tsx` (the Ungroupable and Background blocks moved out), `FaceRepository.ignoreUnnamedFaces`
  (ignores only faces with no person that are not ignored or removed), `ConfigService` (`autoIgnoreBackgroundFaces`, default off), `dbHandlers.ts`
  (uses `backgroundCheckOptions`, shared with the automatic pass), `main.ts`, `PersonIdentificationSection.tsx`, README and user manual.
- Moved: the Ungroupable grid and the Background grid of `People.tsx` -> `SingleFaces.tsx`; their selection and ignore state -> `useSingleFaces.ts`.

## Tests added
`Review.test.tsx`, `SingleFaces.test.tsx`, `useSingleFaces.test.tsx`, `BackgroundFaceIgnoreService.test.ts` (off does nothing, on ignores what the check
marks once, waits for a scan and runs after it, stops between batches when a scan starts or the setting is turned off, retries after ten minutes
when the check fails), `FaceIgnoreUnnamed.test.ts` (never a face with a person), `BackgroundFaceIgnoreDeps.test.ts` (thresholds from the settings);
`EdgeCaseSuggestionPanels` and `useEdgeCaseSuggestions` tests moved to the new tabs.

## Assumptions and risks
- The automatic pass is the only action that changes data without a click: off by default, reversible, logged with a count (no ids), and it ignores
  only faces without a person. Its first pass after turning it on can ignore thousands of faces at once, the same as pressing the button.
- The setting sits in Person Identification (where the other Smart Ignore settings are), not in a *Face check* section: no such section holds settings of this kind.
- `useSingleFaces` expects the list of face ids without a group to keep its identity between renders (the grouping state does); a new array on every
  render would make the face loader start over every time.
- The automatic service is not shown on the Queues page.
