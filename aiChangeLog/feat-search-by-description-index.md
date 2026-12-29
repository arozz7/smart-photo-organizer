# Search by description: the index (plan phase 1)

## Added
- Engine command `embed_images` (`commands/image_embedding.py`, `facelib/image_embedder.py`), SigLIP2 base vision model
  pinned by commit and checksum (`facelib/search_model.py`), stored in the library under `search-models/`.
- "SigLIP2 Search Model" in Manage Models (about 190 MB). Downloading it is what switches indexing on.
- Migration 15 `photo_embeddings`; triggers drop a vector with its photo or when the file changes.
- `BackgroundEmbeddingService` (batches of 16, pauses for scans) and "Photo search index" on the Queues page.

## Behaviour
- Nothing can be searched yet: the search box comes in phase 2.
- There is no setting to turn indexing off once the model is downloaded.

## Risks
- Checked in the rebuilt packaged engine: the model loads on the GPU and vectors match the trial (cosine 0.9999).
  The Manage Models download and the background service have not been run in the app itself.

## Tests
- `test_image_embedding.py`, `photoEmbeddingsMigration`, `PhotoEmbeddingRepository`, `EmbeddingBackfill`,
  `BackgroundEmbeddingDeps`, `searchIndexSource`.
