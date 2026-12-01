# Repairing faces described by the removed model (0.8.45)

Follows `chore-remove-second-face-model.md`. Faces scanned earlier with a blur score below 50 still hold the removed model's embedding.

## Trial before building (read-only, one library)
- Main-model faces read again the same way gave the stored embedding (139 of 139, similarity 1.000), so a repaired face is stored as a new scan would store it.
- 586 of 586 blurry faces were found again; 16% are too weak to be searched.
- 24 of 562 unnamed blurry faces came within grouping distance of a named person; before, such matches only happened with a person whose faces all came from the removed model.

## Changes
- Engine command `reembed_faces` (`commands/face_reembed.py`, `facelib/face_reembed.py`): finds the saved faces of one photo again, in the whole picture and then around each box.
- `FaceRepairService`: started and paused by the user, one photo at a time, waits for scans. Backs the library up before the first start (`backups/library.before-face-repair.<time>.db`, never pruned).
- Each photo is saved in one transaction (`EmbeddingRepairRepository`): embedding and strength, and what must follow (people's averages, search index).
- Names stay. Unnamed repaired faces leave their groups and are grouped again; ignored faces stay ignored. Photos with faces that are not ignored come first.
- A face that cannot be read is only listed in `face_repair_skips`; nothing about it changes. Once no others are waiting, starting again offers it again.
- A face model that cannot load, or gives no embedding, is reported as an engine fault, so nothing is set aside. If 8 photos in a row give no face, the repair pauses and says so.
- The repair's engine calls use the background lane, behind work the user started.
- Embeddings of the removed model are no longer put in the search index, nor used for a person's averages.
- Migration 13: table `face_repair_skips` and a partial index.
- Queues page: **Blurry face repair** row on the Background Work card.

## 0.8.46: faces left on their own are grouped again
- Found on the first real run: grouping takes repaired faces as they are saved, 1 to 7 at a time, so most unmatched ones were left alone and never looked at again (110 of the first 118).
- Once a repair has finished, the repaired faces that are strong enough, unnamed, not ignored and in no group are sent back to grouping, which takes them 50 at a time. Once per finished repair, also for one finished by 0.8.45.

## Tests
- `test_face_reembed.py`, `test_reembed_command.py`, `EmbeddingRepairRepository.test.ts`, `FaceRepairService.test.ts`, `faceRepairHandlers.test.ts`, `FaceRepairRow.test.tsx`, additions to `DatabaseBackup.test.ts`.

## Not covered
- How well grouping 50 at a time brings these faces together is not measured.
- Whether the new name suggestions are right is for the user to judge.
- Averages of life periods are not recalculated; none was made from the removed model's faces in the library tried.
