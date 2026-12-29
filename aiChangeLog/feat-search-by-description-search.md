# Search by description (search plan phase 2)

## Added
- "Describe the photo" on the Search page, best match first, combined with the other filters.
- Several people can be chosen; a photo has to show all of them (before, only the first counted).
- Engine command `embed_text`; the text half of the model and its tokenizer are part of the search model download.

## Behaviour
- The ranking is kept for later pages and made anew for a first page. 62,000 synthetic vectors rank in about 0.1 s.
- A description does not combine with a compound filter. An album with a description cannot be sent to another program.
- A search started while another runs now replaces it (before, it was dropped).

## Tests
- Ranking service, query reply, database queries, the Search hook, Send to, the engine command.
