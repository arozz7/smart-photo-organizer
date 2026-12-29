"""The `embed_text` command: the embedding of a search query."""

import base64
import logging
from typing import Any

from facelib import search_model
from facelib.text_embedder import TextEmbedder

logger = logging.getLogger('ai_engine.text_embedding')

_embedder: TextEmbedder | None = None


def embed_text(payload: dict[str, Any], req_id: int | None = None) -> dict[str, Any]:
    """Embeds ``payload['text']``.

    Returns:
        ``vector`` (base64 of little-endian floats), or ``error``: ``MODEL_MISSING`` until the model is downloaded.
    """
    reply: dict[str, Any] = {'type': 'embed_text_result', 'model': search_model.MODEL_ID, 'reqId': req_id}
    try:
        embedder = _get_embedder()
        if embedder is None:
            return {**reply, 'error': 'MODEL_MISSING'}
        vector = embedder.embed(str(payload['text']))
        return {**reply, 'vector': base64.b64encode(vector.astype('<f4').tobytes()).decode('ascii')}
    except Exception as error:
        logger.exception('Embedding a search query failed')
        return {**reply, 'error': str(error)}


def _get_embedder() -> TextEmbedder | None:
    global _embedder
    if _embedder is None and search_model.is_text_downloaded():
        _embedder = _load()
    return _embedder


def _load() -> TextEmbedder:
    """On the CPU: a query takes a few hundredths of a second there, and the graphics memory stays free."""
    import onnxruntime as ort
    from tokenizers import Tokenizer

    options = ort.SessionOptions()
    options.log_severity_level = 3
    # With more optimisation the half-precision model does not load on the CPU.
    options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
    folder = search_model.folder()
    session = ort.InferenceSession(str(folder / search_model.TEXT_FILE), sess_options=options, providers=['CPUExecutionProvider'])
    tokenizer = Tokenizer.from_file(str(folder / search_model.TOKENIZER_FILE))
    # The file pads and cuts by itself; the embedder does that, around the end marker.
    tokenizer.no_padding()
    tokenizer.no_truncation()
    return TextEmbedder(session, tokenizer)
