# Search by description, combined with people

Status: **phases 0 and 1 done.** Chosen: SigLIP2 base, with the query model run in the engine. Phases 2 to 4 are not
approved yet. The packaged engine runs the photo model on the GPU and matches the trial.

## Goal

Type "birthday cake outdoors", pick one or more people, and get the matching photos ranked by how well they fit.
"More like this" does the same from a photo instead of words.

## How it works

- A CLIP-type model turns each photo into one embedding (a list of numbers), stored once.
- A query (words or a photo) is turned into the same kind of embedding, and photos are ranked by similarity.
- People, date, folder, camera and the other filters stay in SQL. They choose the candidates; similarity orders them.
- Generated tags and descriptions are removed once text search works (phase 6).

## What exists already

| Need | Already there |
|---|---|
| Run the model | `onnxruntime` in the Python engine |
| Split query text into tokens | `tokenizers` in the dev environment (to check in the packaged engine) |
| Index in the background | the `CaptionBackfill` pattern, background AI policy, Queues page |
| Filters and result grid | the Search page |
| Small images to index from | the preview cache, for some photos |

## Interfaces

- **Memory:** `PhotoEmbeddingRepository`: `save(photoId, model, vector)`, `listMissing(model, limit)`,
  `loadAll(model)`, `remove(photoId)`. Table `photo_embeddings (photo_id, model, vector BLOB)`, migration 015.
- **Tools:** engine commands `embed_images(paths)` and `embed_text(text)`.
- **Logic:** `SemanticSearchService.search(query, filter, limit)`: filtered photo ids, score each, return the
  best. It takes both interfaces as arguments, so tests run with mocks and no model.

## Phases

Each build phase is test first, with a change log in `aiChangeLog/` and README and user manual updates.

### 0. Trial (no app changes)
- A throwaway script indexes a few thousand of your photos and runs your own queries. The script and its results
  stay outside the repository (they contain your paths and queries).
- Time file reading (RAW especially) separately from the model, and count how many photos have a cached preview.
- Compare two or three models: results, photos per second, download size.
- Check each model's weights licence, and that the packaged engine can load the model and tokenizer.
- **Stop here if the results are not good enough.**

### 1. Index
- Read the cached preview if there is one, otherwise the original (previews can be cleared).
- Migration, repository, `embed_images`, model download on request.
- Background service: runs after scans, pauses when a scan or other AI work is running, shown on Queues.
- Embeddings are stored with the model name, redone when a file's content changes, deleted with the photo.
- Tests: repository, service (busy, disabled, failing photo, shutdown), engine command.

### 2. Search with people
- The text model is a second download (about 1.1 GB at full precision; check a half-precision one against it). Check
  for it separately, so indexing keeps working for someone who only has the photo model.
- The search request is validated with Zod (query length, filters, result limit).
- Search page: a "Describe the photo" box, a "Best match" sort, results in pages.
- People filter accepts several people ("all of them"). Today only the first one is used.
- Shows how many photos are not indexed yet, so a missing result is explained.
- Tests: ranking together with each filter, several people, empty index, engine unavailable.

### 3. More like this
- Button on a photo. Ranks by that photo's stored embedding, with the same filters.

### 4. Your own tags (proposed)
- Add or remove tags on all selected photos, or on a folder (with its subfolders).
- A folder tag applies to the photos there now. "Keep applying to new photos" can be switched on per tag: photos the
  app later finds in or moved into that folder get it, including edited copies. They are tagged when a scan picks them up.
- Switching it off keeps the tags already given. A tag removed from one photo is not put back.
- Memory: `folder_tag_rules (folder, tag_id)` in a new migration; typed tags are saved as `source = 'user'`
  (today they are saved as `'auto'`, like generated ones).
- Tests: rule applied to new and moved-in photos, not re-applied after removal, switched off, subfolders.

### 5. Stop generating tags (proposed)
- Remove the Smart Tags setting, "Generate Smart Tags", background captioning, its Settings card and Queues entry,
  and "Clear AI Tags". SmolVLM stays for the face checks.
- Remove the code behind them in the same change, with its tests: `BackgroundCaptionService`, `CaptionBackfill`,
  `CaptionRepository`, `captionTiming`, the `vlmEnabled` and `captionTiming` settings, the `captions` background AI
  job, the engine's `generate_tags` command and caption generation, and the tagging step of a scan.
- Update the README and user manual.

### 6. Clear the old tags, once (proposed)
- Back up the database, show what will go, and delete only after your yes: all current tags and descriptions (no tags
  have been typed by hand yet).

### 7. Tidy up
- Fix the Library empty-state text that says descriptions are searched, and the manual's `clip-vit-large`.
- Decide what the Library search box does (it matches file paths only).

## Risks

- **Search can wait.** The engine handles one command at a time, so a text query queues behind long work such
  as grouping. Not measured yet. Decide before phase 1 where the query model runs: in the engine (search may wait), or in
  the app process (a new dependency).
- **Small models miss things:** counting, text inside photos, fine detail. They work best in English.
- **No exact yes or no.** Results are ranked, so weak matches appear at the end.
- **Packaging.** The engine must be rebuilt and the model made available to installed copies.

## Not in the first version

Saving a text search as a smart album, "beach minus people" style queries, tags generated from embeddings.

Order: 2 (text search), then 4, 5 and 6. Phase 3 can come at any point after 2.

## Phase 0 results

Run on a library of about 60,000 photos (JPEG and RAW) with an RTX 4070 Ti SUPER. Scripts and results are kept
outside the repository.

| Model | Licence on Hugging Face | Photos per second | Own photo in top 10 / top 50 | Download used |
|---|---|---|---|---|
| CLIP ViT-B/32 | MIT | 420 | 29% / 51% | about 430 MB |
| **SigLIP2 base 224** | Apache 2.0 | 250 | **50% / 71%** | about 1.3 GB |
| CLIP ViT-L/14 | not tagged | 190 | 32% / 53% | about 1.1 GB |

- The score uses the first sentence of a photo's existing description as the query and checks where that photo
  ranks among all photos. It compares models; it is not a measure of how useful real searches feel.
- Ranking all photos takes under 10 ms; turning the query into numbers about 20 ms on the CPU.
- Nearly every photo has a cached preview. Previews read in 13 to 40 ms, original RAW files in about 700 ms.
- The half-precision CLIP text model gives wrong output (0.70 similarity to full precision). Use full-precision
  text models, or verify a smaller one against full precision before using it.
- The packaged engine already contains `onnxruntime` (CUDA provider included) and `tokenizers`. GPU use probably
  depends on the AI runtime's CUDA libraries. No model has been run inside it yet.
- CPU only, model time alone: SigLIP2 16 photos per second (about an hour for 60,000), CLIP ViT-B/32 73. On the CPU
  the half-precision photo model loads only with graph optimisation set to basic.
- 16 photos could not be read, none with a preview: 15 JPEG and 1 RAW. Phase 1 needs the engine's RAW-capable,
  tolerant loader for the fallback to the original, and a test for it.
- The SigLIP2 tokenizer file pads by itself. Turn that off before adding the end marker, and test token ids against
  the reference processor.
- **Not measured:** how long a search waits when the engine is busy with other work.
