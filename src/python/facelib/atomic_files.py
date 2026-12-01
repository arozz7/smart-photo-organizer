"""Writing files so that an interrupted write leaves nothing that looks complete."""

import os
import shutil
import zipfile
from collections.abc import Iterator
from contextlib import contextmanager


@contextmanager
def replacing(path: str) -> Iterator[str]:
    """Gives a temporary path to write to and moves it over ``path`` once the block has finished.

    Args:
        path: The file to create or replace.

    Yields:
        The temporary path. It is removed if the block raises, and ``path`` stays as it was.
    """
    temporary = f"{path}.{os.getpid()}.tmp"
    try:
        yield temporary
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.remove(temporary)


def extract_into_place(archive: str, target: str) -> None:
    """Unpacks a zip into ``target`` by way of a staging folder beside it.

    A new ``target`` appears all at once. An existing one is added to only after the whole archive was unpacked.

    Args:
        archive: The zip file.
        target: The folder the content belongs in.
    """
    staging = f"{target}.partial"
    shutil.rmtree(staging, ignore_errors=True)  # left by an interrupted unpacking
    try:
        with zipfile.ZipFile(archive, "r") as zipped:
            zipped.extractall(staging)
        if os.path.exists(target):
            shutil.copytree(staging, target, dirs_exist_ok=True)
        else:
            os.replace(staging, target)
    finally:
        shutil.rmtree(staging, ignore_errors=True)
