# Smart Tags removed (search plan phase 5, done first)

## Removed
- The Smart Tags setting, "Descriptions and tags" timing, "Generate Smart Tags", background captioning with its
  Settings card and Queues entry, "Clear AI Tags", and the "Tagging" tab of the advanced settings.
- Files: `BackgroundCaptionService`, `CaptionBackfill`, `captionTiming`, `CaptionRepository`, `useDescriptionMode`.
- Engine: `generate_tags`, caption generation and the tagging step of a scan.

- "Cleanup Tags" (split tags into single words, which would break tags typed by hand), with `db:cleanupTags`.

## Kept
- Tags and descriptions already stored are still shown and filterable; they are cleared later, once, after approval.
- SmolVLM, which the face checks use.
- The face check's run mode is still seeded from the old shared setting.

## Behaviour changes
- A fast scan that finds no face now always retries with the balanced mode (before, tags could stop it on the CPU).
- The empty search result no longer claims descriptions are searched.
