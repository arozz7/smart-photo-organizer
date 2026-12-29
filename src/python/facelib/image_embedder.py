"""Turns photos into the embeddings that search by description compares against."""

import logging
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageFile, ImageOps

from facelib.search_model import INPUT_SIZE

logger = logging.getLogger('ai_engine.image_embedder')

RAW_EXTENSIONS = frozenset({'.arw', '.cr2', '.cr3', '.nef', '.dng', '.orf', '.rw2', '.kdc', '.mrw', '.raf', '.pef', '.srw'})


def load_for_embedding(preview_path: str | None, file_path: str) -> Image.Image:
    """The photo as an upright RGB image: from its preview when that can be read, else from the file itself.

    Raises:
        Exception: Neither could be read.
    """
    if preview_path and Path(preview_path).is_file():
        try:
            return _open(preview_path)
        except Exception as error:
            logger.debug(f'Preview could not be read, using the original: {error}')
    if Path(file_path).suffix.lower() in RAW_EXTENSIONS:
        return _develop_raw(file_path)
    return _open(file_path)


def _open(path: str) -> Image.Image:
    ImageFile.LOAD_TRUNCATED_IMAGES = True
    with Image.open(path) as image:
        image.draft('RGB', (INPUT_SIZE * 2, INPUT_SIZE * 2))  # decodes a large JPEG at a fraction of its size
        return ImageOps.exif_transpose(image).convert('RGB')


def _develop_raw(path: str) -> Image.Image:
    import rawpy

    with rawpy.imread(path) as raw:
        return Image.fromarray(raw.postprocess(half_size=True))


def prepare(image: Image.Image) -> np.ndarray:
    """The model's input for one photo: squashed to a square, channels first, from -1 to 1."""
    resized = image.resize((INPUT_SIZE, INPUT_SIZE), Image.Resampling.BILINEAR)
    return (np.asarray(resized, np.float32) / 127.5 - 1.0).transpose(2, 0, 1)


class ImageEmbedder:
    """Runs the vision half of the model. The session is passed in, so tests need no model."""

    def __init__(self, session: Any) -> None:
        self._session = session
        source = session.get_inputs()[0]
        self._input_name = source.name
        self._half = 'float16' in source.type

    def embed(self, arrays: list[np.ndarray]) -> np.ndarray:
        """One vector of length 1 for each prepared photo."""
        batch = np.stack(arrays)
        if self._half:
            batch = batch.astype(np.float16)
        vectors = self._session.run(['pooler_output'], {self._input_name: batch})[0].astype(np.float32)
        return vectors / np.linalg.norm(vectors, axis=1, keepdims=True)
