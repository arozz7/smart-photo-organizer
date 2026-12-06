# Plan: review the turned faces the grouping pass confirmed

**Status:** approved 2026-12-06 and built (`aiChangeLog/feat-review-grouped-turned-faces.md`); the owner has not looked at it in a build yet. One change from this plan: a fourth head-turn choice instead of a separate select, and no doubt level while it is on (the model scored these faces low, so any level hid most of them).

## Why
Before the suggestion fix (`29da6c7`, faces turned more than 45 degrees are never the basis of a suggestion) the grouping pass assigned faces to people from turned faces. 759 of these faces are assigned and confirmed (`assignment_source = 'auto_suggestion'`, `ABS(pose_yaw) >= 45`), spread over 25 people. Measured read-only on the production library on 2026-12-06: all 759 already have a visibility score, so the existing Doubtful faces list can show them. Other turned assigned faces come from other routes and are not part of this: 1,862 from profile matching (on purpose), 534 re-match, 221 scan, 79 auto scan.

## What exists
`Edge Cases > Doubtful faces` (`DoubtfulFaceRepository`, `DoubtfulFaceService`, `doubtful:*` channels, `DoubtfulFaces`): assigned faces by the model's score, a "turned / frontal / all" filter, a person filter, and three actions with exact Undo (Keep, Back to suggestions, Not a face). See `doubtful-assigned-faces-plan.md`.

## The change
One more filter on that list: **How it was assigned**, with "Any" (today) and "By grouping before the fix" (`auto_suggestion`). With "turned" and the lowest level, the list shows exactly these 759 faces, the most doubtful first, and the three actions work as they do now. No new table, no automatic change, no new action.

### Phase 1: backend (tests first)
- `DoubtfulFaceRepository`: a `source` filter (`'any' | 'auto_suggestion'`) added to the same SQL clause helpers that `turn` uses (parameterised, no string interpolation of user input); the counts per level, the people list and the page query all take it.
- `DoubtfulFaceService` and the `doubtful:*` handlers: validate the new field with Zod; unknown value fails closed (`any`).
- Tests: the filter keeps only `auto_suggestion` faces; combined with `turn: 'turned'`; counts and people agree with the page; the actions (Keep, Back to suggestions, Not a face, Undo) still re-check the face in SQL and work on a face found through the new filter.

### Phase 2: the page
- `DoubtfulFaces`: a select "How it was assigned" next to the turn filter; the level counts update with it; a one-line note when the filter is on ("These faces were assigned by the grouping pass before turned faces were excluded").
- Tests: the select sends the value, the counts follow, the note shows only when the filter is on.

### Phase 3
Change log `aiChangeLog/`, the doubtful plan's status line, README only if the list is described there.

## Not included
Judging whether the person is right (the model scores whether a clear face is visible, not who it is); changing the 1,862 profile-match faces; a bulk "undo all". Review is by the owner, face by face or by person.

## Risks
Low: read paths plus an existing, tested set of actions. The counts query gets one more condition; its time will be measured on the real library before the page uses it (the page loads it once, not on a timer).

## Decisions needed
1. Approve the plan as written.
2. Level to start at: "lowest level" (all 759, ordered by doubt) is proposed; or the existing default of 3.
