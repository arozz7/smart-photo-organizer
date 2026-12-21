# Plan: remove boxes that are not faces (tombstone), with a one-off clean-up

**Status:** approved by the owner 2026-12-06 (all ignored faces and unreviewed ones; tombstone; one-off clean-up; a Removed list). Phase 1 (audit) first, then a report before phase 2.

## 1. Problem
Ignore only sets a flag: the face record, its 512-number descriptor and its place in every count stay. Measured read-only on the production library (2026-12-06): **47,884 of 201,003 face records are ignored** (28,976 by the owner, 18,908 by the background check), none assigned, holding about 98 MB of descriptors in a 1.36 GB database. They add nothing to a search for a person, and many more non-faces wait unreviewed in Review Needed.

## 2. Why not delete the records
The scanner keeps ignored faces as a rejection memory (`FaceService.ts`, Phase 79): a new detection that overlaps an ignored box is dropped on rescan. Deleting the record would bring the same hand or flower back at the next rescan.

## 3. Design: a tombstone marked by a new column `removed_at`
**Changed during phase 2 (2026-12-06):** `faces.ignore_source` has a CHECK constraint (`'user'` or `'background_verification'`) in the real database, so `'removed'` cannot be written without rebuilding the 201,000-row table. Migration 14 adds a nullable `faces.removed_at` instead (additive, with a small index of the removed); `ignore_source` keeps its value, so the Removed list can still tell who removed a face. Wherever this plan says `ignore_source = 'removed'`, read `removed_at IS NOT NULL`.

A removed face keeps **only** what the rejection memory needs: `photo_id`, `box_json` and `score`, with `is_ignored = 1` and `removed_at` set. Cleared: `descriptor`, `descriptor_v2`, `person_id`, `bucket_id`, `suggested_person_id`, `match_distance`, pose, quality and age fields, `needs_bucketing = 0`. The descriptor columns are already nullable and most queries already say `descriptor IS NOT NULL`.
- **Irreversible** by design (the descriptor is gone). Ignore stays as it is, for faces the owner may want back; **Remove** is a separate, confirmed action.
- Removed faces never come back in: Review Needed, any search or matching, the face check queue (`face_visibility`), the Not a Face? / Pictures? lists, counts, the vector index, "Ignored faces" restore.

## 4. Where the action appears
1. **Review Needed:** next to Ignore for a group, selected faces and single faces ("Remove: not a face").
2. **Edge Cases tabs:** Not a Face?, Pictures? and Doubtful faces: a "Remove" button beside the existing actions, for the selection or the whole filtered list, with the number in the confirmation.
3. **Settings > Database Management, "Clean up ignored faces" (one-off, also reusable):** shows counts per source (owner 28,976 / background check 18,908) with tick boxes, then removes. Before it starts, a copy of the database file is made next to it (about 1.4 GB; it refuses if the disk has no room) and the run is done in batches of 1,000 with progress, so it can be stopped; a removed batch stays removed. After it, an optional **Compact database** step (VACUUM) gives the space back.

## 5. Phases (each a commit, tests first)
**Phase 1: audit (no behaviour change).** List every query and screen that reads ignored faces or descriptors (rematch, bucketing re-check, face check queue, vector index sync, ignored-faces page, undo logs `face_flags` / `doubtful_log` / `picture_log`, reference faces) and say what a face with no descriptor does there. Result in this plan before phase 2.
**Phase 2: backend (done 2026-12-06, see `aiChangeLog/feat-remove-non-faces-backend.md`).** `FaceRepository.removeFaces(ids)`: chunked, one transaction per chunk, refuses assigned faces unless told to unassign (Doubtful), refuses reference faces. Zod `.strict()` IPC `faces:remove` with an id cap; background-check queue and lists skip `ignore_source = 'removed'`; logged counts only (no ids of people). Tests: only the tombstone fields remain; a rescan of the photo does not recreate the face (rejection memory); counts and lists no longer include removed faces; assigned and reference faces are refused; invalid input fails closed; undo entries of removed faces are dropped.
**Phase 3: buttons (done 2026-12-06, see `aiChangeLog/feat-remove-non-faces-buttons.md`).** Review Needed and the three Edge Cases tabs; confirmation dialog states the number and that it cannot be undone. Tests: the dialog, the call, the lists refresh.
**Phase 4: clean-up (done 2026-12-06 except Compact, see `aiChangeLog/feat-remove-non-faces-cleanup.md`).** Preview counts per source, backup copy, batches with progress and stop, optional VACUUM. Tests: counts match the preview, a stopped run leaves a consistent database, no backup space refuses. The real run is done by the owner, with the app's other jobs idle.
**Phase 5: Removed list (Edge Cases) (done 2026-12-06, see `aiChangeLog/feat-remove-non-faces-removed-list.md`; Restore uses a normal scan of the photo, not a clean rescan, and the scan now skips removed faces).** Read-only grid of removed faces (crop cut from the photo and box, filter by who removed it, count) with **Restore**: deletes the tombstone and queues a rescan of its photo, so the face is detected again with a new descriptor and returns to Review Needed (the old descriptor cannot come back; the confirmation says so). Tests: the list shows only tombstones; Restore removes the tombstone and queues the rescan; a restored face is not matched by the rejection memory.
**Docs:** README and `docs/guides/user_manual.md` (Remove vs Ignore, the clean-up), change log `aiChangeLog/feat-remove-non-faces.md`.

## 6. Risks and open points
- A face wrongly removed cannot be recovered; that is why the confirmation shows the count, the clean-up backs up first, and Ignore stays for doubtful cases.
- "Ignored by the owner" can include real people the owner chose not to name; the clean-up's tick box for that group is separate, and the owner decides (asked and answered 2026-12-06: include them).
- The audit may find a screen that assumes ignored faces have descriptors; those are fixed in phase 2 before any removal is offered.
- The vector index may hold removed faces' entries; phase 1 says whether a rebuild is needed.

## 7. Decisions needed
1. Approve the plan (phase 1 first, then a report before phase 2).
2. Backup copy before the clean-up: proposed as a copy of the database file; say if you prefer another place.

## 8. Phase 1 audit result (2026-12-06, read only; no behaviour changed)
Checked every query that reads ignored faces or descriptors (about 45 places in `electron/`) and the database itself (no foreign keys from log tables to `faces`, no triggers; `faces` cascades from `photos` and sets `person_id` null with `people`).

**Already safe (no change):** every list, count and search that reads unassigned or assigned faces excludes ignored faces (`is_ignored = 0`) or requires `descriptor IS NOT NULL`: Review Needed (`getUnassignedDescriptors`), the yaw read, the search index (`SEARCH_INDEX_FACE_WHERE`), the dashboard, person counts, buckets, photo filters, the face check queues (assigned and unassigned), contextual matching, the data upgrade, suggestion lists. A tombstone is invisible to all of them.

**Needs a change in phase 2 (found by the audit):**
| Place | Problem with a tombstone | Change |
|---|---|---|
| `FaceRepository.getIgnoredFaces` (Ignored faces page, `db:getIgnoredFaces`) | lists every ignored face, so tombstones (no descriptor) would appear | exclude `ignore_source = 'removed'`; they are shown by the Removed list (phase 5) |
| `FaceRepository.restoreFaces` (`db:restoreFaces`) | would set `is_ignored = 0` on a tombstone and create a face with no descriptor | refuse tombstones (only the Removed list's Restore may touch them) |
| Re-check of ignored faces (`BackgroundBucketingService`, `dbHandlers.ts:566`) | the total counts tombstones; the work is offset-based, so removing faces while it runs shifts the offset | count only faces with a descriptor; the clean-up refuses to start while the re-check is running |
| `EmbeddingRepairRepository` (`f.embedding_norm < limit`) | a tombstone keeping its old norm would be picked for repair with nothing to repair | clear `embedding_norm` (NULL compares false) |
| Lists built on `face_flags` (Not a Face? ignored kind, Pictures?) and on `doubtful_log`, `picture_log`, `rematch_log`, `profile_suggestion_log`, `assignment_repair_log`, `suggestion_repair_log`, `face_repair_skips` | rows stay behind for a removed face (no foreign keys), so lists and counts would still include it | delete the rows of the removed face ids in the same transaction (191,935 `face_flags` rows today) |

**Keep on the tombstone:** `score` (the scan's overlap clean-up ranks faces by it; clearing it would let a real face displace the tombstone). One behaviour that already exists and is not changed: that clean-up may delete an ignored face that overlaps a higher-scoring unconfirmed face; the rejection memory then holds for the higher-scoring box instead.

**Index:** the search index holds only faces of named people, so removed faces are not in it and no rebuild is needed.

**Phase 2 may start** with these changes added to its tests (each row above gets a test).
