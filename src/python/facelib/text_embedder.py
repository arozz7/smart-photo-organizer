"""Turns a search query into an embedding that can be compared with those of photos."""

from typing import Any

import numpy as np

# What the model was trained with: lower case, this many tokens, the end marker last and padding after it.
LENGTH = 64
END = 1
PADDING = 0


class TextEmbedder:
    """Runs the text half of the model. Session and tokenizer are passed in, so tests need no model."""

    def __init__(self, session: Any, tokenizer: Any) -> None:
        self._session = session
        self._tokenizer = tokenizer

    def embed(self, text: str) -> np.ndarray:
        """One vector of length 1 for the query."""
        ids = self._tokenizer.encode(text.lower()).ids[:LENGTH]
        if not ids or ids[-1] != END:
            ids = ids[:LENGTH - 1] + [END]
        ids = ids + [PADDING] * (LENGTH - len(ids))
        vector = self._session.run(['pooler_output'], {'input_ids': np.array([ids], np.int64)})[0][0].astype(np.float32)
        return vector / np.linalg.norm(vector)
