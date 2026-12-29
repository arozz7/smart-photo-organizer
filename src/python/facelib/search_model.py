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
DOWNLOAD_BYTES = 186_039_516
VISION_FILE = 'vision_model_fp16.onnx'
# Local name -> (name in the repository, SHA-256 of the content).
FILES: dict[str, tuple[str, str]] = {
    VISION_FILE: (
        'onnx/vision_model_fp16.onnx',
        'a1959f7bd3993a607e48839f6d01e25b876fe76afda301b028b78eef68aabd95',
    ),
}

Progress = Callable[[int, int], None] | None
Fetch = Callable[[str, str, Progress], object]


class DownloadCorrupted(Exception):
    """A downloaded file does not have the expected content."""


def folder() -> Path:
    """Where the model is kept: in the library, beside the AI runtime so reinstalling that leaves it alone."""
    return Path(utils.LIBRARY_PATH) / 'search-models' / MODEL_ID


def is_downloaded() -> bool:
    """True when every file is there. A file is only put there after its checksum matched."""
    return all((folder() / name).is_file() for name in FILES)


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
    for name, (remote, checksum) in FILES.items():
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
