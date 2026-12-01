# Weak faces out of matching; a mis-assigned check that handles many ages (0.8.34)

**Branch:** `feature/pictures-suggestions`.

## Why (measured read-only on the real library)
- Pumpkins, toys, clouds and hands were suggested as particular people. A few confirmed faces with very little face in them (a chin from below, the back of an ear) have very weak embeddings, and so do those non-faces: one such face was the nearest indexed face of 659 weak detections.
- "Find Misassigned" compared each face with the average of the person's confirmed faces. For people photographed over many years the audit flagged 554 of one person's 3,609 confirmed faces, nearly all correct.

## Weak faces
- `searchIndexFaces.ts`: `embeddingNorm`, and the one SQL condition for "in the search index" used by `getNamedFaceDescriptors` and `NamedFaceFingerprintRepository`. Left out: strength from 1.5 up to 14 (a clear face is about 21; about 1 means stored already normalised, strength unknown, kept).
- Migration 010: `faces.embedding_norm`, filled for stored faces. `FaceService` and the face splitting in `BackgroundVerificationService` set it for new ones.
- Replay on the library: weak detections matched fell from 1,029 to 22; clear faces with a match stayed at 9,781. The alternative (a search limit of 0.65 L2 instead of 0.65 squared) removed 75% of clear matches and was rejected.
- The faces stay assigned. The index rebuilds by itself after the upgrade. Centroid matching is unchanged (it matched none of the weak detections).

## Mis-assigned check
- `faceSupport.ts`: a face is supported when at least 3 other confirmed faces are within distance 1.0. Stops early once supported, so only doubtful faces are compared with all.
- `FaceOutlierService`: used with 4 or more confirmed faces, for the regular check and the audit; 1-3 confirmed faces keep the average method.
- Replay: audit flags 554 -> 24, 266 -> 4, 121 -> 11, 84 -> 4 (four most photographed people); faces of other people were still all flagged (sample of up to 2,000 per person from other well-photographed people).

## Saved suggestions cleared (0.8.35)
- Earlier scans had saved a suggestion on 2,414 weak unassigned faces (2,266 for one person) through the index search.
- Migration 011 (approved by the owner) removes `suggested_person_id` and `match_distance` from those faces and keeps both in `suggestion_repair_log`. Person, tier, group and ignored state are unchanged; changing the tier would have queued faces for the background vision check.
- Test: `weakSuggestionsMigration.test.ts`.
- Not covered: suggestions on faces of normal strength, some of which may also be wrong.

## Tests (written first)
`embeddingNormMigration.test.ts`, `SearchIndexMembership.test.ts`, `faceSupport.test.ts`, `FaceOutlierService.test.ts`; schema updates in existing tests.

## Assumptions and risks
- The limit of 14 was tuned on the current library. Re-check it after a batch of old photo scans: faded pictures may give confirmed faces just above it. The newest 1,500 faces all have raw (not normalised) embeddings, so the rule applies to new scans.
- Three or more similar wrong faces confirmed together vouch for each other.
- The first photos of a new age are flagged until a few are confirmed.
- Infants and close relatives were not measured separately.
- About 13,000 stored embeddings are already normalised; clear ones among them matched nobody in the replay. Not investigated.
