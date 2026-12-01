"""Fetches the AI runtime archive, which a release holds in numbered parts (``.001``, ``.002``, ...)."""

import logging
import shutil
from pathlib import Path
from typing import Callable

import requests

logger = logging.getLogger('ai_engine.runtime_download')

Progress = Callable[[int, int], None] | None
Fetch = Callable[[str, str, Progress], str]


class RuntimeDownloadError(Exception):
    """A part could not be downloaded, so there is no complete archive."""


def fetch_runtime_archive(address: str, archive: str, fetch: Fetch, progress: Progress = None) -> None:
    """Downloads the runtime archive to ``archive``.

    Parts are fetched in order until one is not there. With no first part, the address is taken to be a single file.
    Any other failure stops the download, so an archive with parts missing is never produced.

    Args:
        address: The archive's address, without a part number.
        archive: Where to write the archive.
        fetch: Downloads one address to one file; raises when it cannot.
        progress: Called with the bytes received and expected of the file being fetched.

    Raises:
        RuntimeDownloadError: A part failed for any reason other than not being there.
    """
    whole = Path(archive)
    _remove_earlier(whole)
    parts: list[Path] = []
    try:
        while True:
            number = len(parts) + 1
            part = _fetch_part(address, whole, number, fetch, progress)
            if part is None:
                break
            parts.append(part)
        if parts:
            _join(parts, whole)
        else:
            logger.info("No numbered parts; downloading a single file")
            fetch(address, str(whole), progress)
    finally:
        _discard(parts)


def _fetch_part(address: str, archive: Path, number: int, fetch: Fetch, progress: Progress) -> Path | None:
    """Downloads one part. None when there is no such part."""
    suffix = f".{number:03d}"
    target = archive.with_name(archive.name + suffix)
    _remove_earlier(target)
    logger.info(f"Downloading runtime part {number}")
    try:
        fetch(address + suffix, str(target), progress)
    except Exception as error:
        if _is_not_there(error):
            return None
        raise RuntimeDownloadError(
            f"Part {number} of the AI runtime could not be downloaded, so nothing was installed: {error}"
        ) from error
    return target


def _is_not_there(error: Exception) -> bool:
    return isinstance(error, requests.HTTPError) and getattr(error.response, 'status_code', None) == 404


def _remove_earlier(path: Path) -> None:
    """Removes a file an earlier attempt left; the download would take it to be complete."""
    path.unlink(missing_ok=True)


def _join(parts: list[Path], archive: Path) -> None:
    logger.info(f"Joining {len(parts)} runtime parts")
    with archive.open('wb') as whole:
        for part in parts:
            with part.open('rb') as piece:
                shutil.copyfileobj(piece, whole)
            _discard([part])  # as it goes: the parts and the archive together need twice the space


def _discard(parts: list[Path]) -> None:
    for part in parts:
        try:
            part.unlink(missing_ok=True)
        except OSError as error:
            logger.warning(f"A downloaded runtime part could not be removed: {error}")
