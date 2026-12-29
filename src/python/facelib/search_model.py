"""The model behind search by description: which files it is, where they are kept and how they are fetched."""

import hashlib
import logging
from pathlib import Path
from typing import Callable

from facelib import utils

logger = logging.getLogger('ai_engine.search_model')

# The name stored with every embedding. Change it when the model or the image preparation changes: photos are
# then indexed again. The app holds the same name (electron/core/services/searchModel.ts).
MODEL_ID = 'siglip2-b224-v1'
CARD_NAME = 'SigLIP2 Search Model'
REPOSITORY = 'onnx-community/siglip2-base-patch16-224-ONNX'
REVISION = 'dedd1e35000301332db9d8d769b3c0f9d5af72ad'
INPUT_SIZE = 224
VISION_FILE = 'vision_model_fp16.onnx'
TEXT_FILE = 'text_model_fp16.onnx'
TOKENIZER_FILE = 'tokenizer.json'
# Local name -> (name in the repository, SHA-256 of the content, size in bytes).
FILES: dict[str, tuple[str, str, int]] = {
    VISION_FILE: (
        'onnx/vision_model_fp16.onnx',
        'a1959f7bd3993a607e48839f6d01e25b876fe76afda301b028b78eef68aabd95',
        186_039_516,
    ),
    TEXT_FILE: (
        'onnx/text_model_fp16.onnx',
        '711da56ada0a4aa11c7dd3320df741081a3cae4f0ae1b5e5c6d5b294738d0eb0',
        564_862_230,
    ),
    TOKENIZER_FILE: (
        'tokenizer.json',
        'cb9140fae3ac5122c972d37adf83e1248471a38147ad76f8215c8872c6fd8322',
        34_363_039,
    ),
}
# Indexing photos needs only the first; searching them needs the others too.
VISION_FILES = (VISION_FILE,)
TEXT_FILES = (TEXT_FILE, TOKENIZER_FILE)

Progress = Callable[[int, int], None] | None
Fetch = Callable[[str, str, Progress], object]


class DownloadCorrupted(Exception):
    """A downloaded file does not have the expected content."""


def folder() -> Path:
    """Where the model is kept: in the library, beside the AI runtime so reinstalling that leaves it alone."""
    return Path(utils.LIBRARY_PATH) / 'search-models' / MODEL_ID


def is_downloaded() -> bool:
    """True when photos can be indexed. A file is only put in place after its checksum matched."""
    return all((folder() / name).is_file() for name in VISION_FILES)


def is_text_downloaded() -> bool:
    """True when queries can be turned into embeddings."""
    return all((folder() / name).is_file() for name in TEXT_FILES)


def missing_bytes() -> int:
    """How much is left to download."""
    return sum(size for name, (_, _, size) in FILES.items() if not (folder() / name).is_file())


def download(fetch: Fetch, progress: Progress = None) -> Path:
    """Fetches the files that are missing, keeping each only when its checksum matches.

    Args:
        fetch: Downloads one address to one file; raises when it cannot.
        progress: Called with the bytes received and expected of the file being fetched.

    Returns:
        The folder the model is in.

    Raises:
        DownloadCorrupted: A file arrived with other content than expected.
    """
    target = folder()
    target.mkdir(parents=True, exist_ok=True)
    for name, (remote, checksum, _) in FILES.items():
        final = target / name
        if final.is_file():
            continue
        unchecked = target / f'{name}.unchecked'
        unchecked.unlink(missing_ok=True)  # the download would take what an earlier attempt left to be complete
        fetch(f'https://huggingface.co/{REPOSITORY}/resolve/{REVISION}/{remote}', str(unchecked), progress)
        if _sha256(unchecked) != checksum:
            unchecked.unlink()
            raise DownloadCorrupted(f'{name} was not downloaded correctly; try again')
        unchecked.replace(final)
        logger.info(f'Search model file ready: {name}')
    return target


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open('rb') as handle:
        for chunk in iter(lambda: handle.read(1 << 20), b''):
            digest.update(chunk)
    return digest.hexdigest()
