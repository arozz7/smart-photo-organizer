"""The `embed_images` command: embeddings of a few photos, for search by description."""

import base64
import logging
import os
from typing import Any

from facelib import faces, search_model
from facelib.image_embedder import ImageEmbedder, load_for_embedding, prepare

logger = logging.getLogger('ai_engine.image_embedding')

_embedder: ImageEmbedder | None = None


def embed_images(payload: dict[str, Any], req_id: int | None = None) -> dict[str, Any]:
    """Embeds each photo in ``payload['items']`` (``id``, ``previewPath``, ``filePath``).

    Returns:
        ``results`` holds ``id`` and ``vector`` (base64 of little-endian half floats), with ``vector`` None for a
        photo that cannot be read. ``error`` is set, and ``results`` empty, when the model cannot run at all.
    """
    reply: dict[str, Any] = {'type': 'embed_images_result', 'model': search_model.MODEL_ID, 'results': [], 'reqId': req_id}
    try:
        embedder = _get_embedder()
        if embedder is None:
            return {**reply, 'error': 'MODEL_MISSING'}
        items = payload.get('items', [])
        arrays, readable = [], []
        for item in items:
            try:
                arrays.append(prepare(load_for_embedding(item.get('previewPath'), item['filePath'])))
                readable.append(item['id'])
            except Exception as error:
                logger.info(f"Photo {item.get('id')} cannot be read for search: {type(error).__name__}")
        vectors = dict(zip(readable, embedder.embed(arrays))) if arrays else {}
        reply['results'] = [{'id': item['id'], 'vector': _encode(vectors.get(item['id']))} for item in items]
        return reply
    except Exception as error:
        logger.exception('Embedding photos failed')
        return {**reply, 'error': str(error)}


def _encode(vector: Any) -> str | None:
    return None if vector is None else base64.b64encode(vector.astype('<f2').tobytes()).decode('ascii')


def _get_embedder() -> ImageEmbedder | None:
    """The loaded model, or None while it has not been downloaded."""
    global _embedder
    if _embedder is None and search_model.is_downloaded():
        _embedder = ImageEmbedder(_open_session())
    return _embedder


def _open_session() -> Any:
    """Loads the model on the GPU where that works, else on the CPU.

    The half-precision model needs a different optimisation level on each: full on the GPU (with the basic level its
    vectors come out wrong there), basic on the CPU (with more it does not load). Which one is in use is only known
    after loading: a GPU provider that is listed can still fail.
    """
    try:
        import torch  # noqa: F401 - loads the CUDA libraries the GPU provider needs
    except ImportError:
        pass
    import onnxruntime as ort

    # The same choice as face detection; before that has been made, whatever this machine offers.
    wanted = faces.CURRENT_PROVIDERS or ['CUDAExecutionProvider']
    available = ort.get_available_providers()
    gpu = [p for p in wanted if (name := p[0] if isinstance(p, tuple) else p) != 'CPUExecutionProvider' and name in available]
    if gpu:
        try:
            session = _session(ort, gpu + ['CPUExecutionProvider'], basic=False)
            if session.get_providers()[0] != 'CPUExecutionProvider':
                return session
        except Exception as error:
            logger.warning(f'Search model could not be loaded on the GPU, using the CPU: {type(error).__name__}')
    return _session(ort, ['CPUExecutionProvider'], basic=True)


def _session(ort: Any, providers: list, basic: bool) -> Any:
    options = ort.SessionOptions()
    options.log_severity_level = 3
    if basic:
        options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
    options.intra_op_num_threads = max(1, (os.cpu_count() or 2) // 2)  # indexing on the CPU leaves room for the user
    session = ort.InferenceSession(str(search_model.folder() / search_model.VISION_FILE), sess_options=options, providers=providers)
    logger.info(f'Search model loaded on {session.get_providers()[0]}')
    return session
