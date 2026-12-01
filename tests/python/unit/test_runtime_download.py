"""The runtime archive comes in numbered parts. Only "not there" ends the list; any other failure fails the download."""
import os
import sys
from unittest.mock import MagicMock

import pytest
import requests

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../src/python")))

import enhance  # noqa: E402
from commands import utilities  # noqa: E402
from facelib.runtime_download import RuntimeDownloadError, fetch_runtime_archive  # noqa: E402

ADDRESS = "https://example.test/rt.zip"


def http_error(status: int) -> requests.HTTPError:
    return requests.HTTPError(f"{status} error", response=MagicMock(status_code=status))


class Host:
    """Stands in for the download: serves the given files and answers 404 for any other."""

    def __init__(self, files: dict[str, bytes], failures: dict[str, Exception] | None = None):
        self.files, self.failures, self.asked = files, failures or {}, []

    def __call__(self, url, path, progress=None):
        self.asked.append(url)
        if url in self.failures:
            raise self.failures[url]
        if url not in self.files:
            raise http_error(404)
        if not os.path.exists(path):  # as the real download does: an existing file is taken to be complete
            with open(path, "wb") as saved:
                saved.write(self.files[url])
        return path


def parts(*contents: bytes) -> dict[str, bytes]:
    return {f"{ADDRESS}.{number:03d}": content for number, content in enumerate(contents, start=1)}


def test_parts_are_joined_in_order_until_one_is_not_there(tmp_path):
    host = Host(parts(b"one-", b"two-", b"three"))
    archive = tmp_path / "rt.zip"

    fetch_runtime_archive(ADDRESS, str(archive), host)

    assert archive.read_bytes() == b"one-two-three"
    assert host.asked[-1] == f"{ADDRESS}.004"
    assert os.listdir(tmp_path) == ["rt.zip"]


@pytest.mark.parametrize("failure", [requests.ConnectionError("connection reset"), http_error(503), OSError("disk full")])
def test_a_later_part_that_fails_stops_the_download(tmp_path, failure):
    host = Host(parts(b"one-", b"two-", b"three"), {f"{ADDRESS}.002": failure})

    with pytest.raises(RuntimeDownloadError, match="Part 2"):
        fetch_runtime_archive(ADDRESS, str(tmp_path / "rt.zip"), host)

    assert os.listdir(tmp_path) == []
    assert f"{ADDRESS}.003" not in host.asked


def test_an_address_without_parts_is_a_single_file(tmp_path):
    host = Host({ADDRESS: b"whole"})
    archive = tmp_path / "rt.zip"

    fetch_runtime_archive(ADDRESS, str(archive), host)

    assert archive.read_bytes() == b"whole"
    assert host.asked == [f"{ADDRESS}.001", ADDRESS]


def test_a_first_part_that_fails_is_not_taken_for_a_single_file(tmp_path):
    host = Host({ADDRESS: b"whole"}, {f"{ADDRESS}.001": requests.ConnectionError("offline")})

    with pytest.raises(RuntimeDownloadError, match="Part 1"):
        fetch_runtime_archive(ADDRESS, str(tmp_path / "rt.zip"), host)

    assert host.asked == [f"{ADDRESS}.001"]


def test_files_left_by_an_earlier_attempt_are_not_used(tmp_path):
    archive = tmp_path / "rt.zip"
    archive.write_bytes(b"old whole")
    (tmp_path / "rt.zip.001").write_bytes(b"old part")

    fetch_runtime_archive(ADDRESS, str(archive), Host(parts(b"new")))

    assert archive.read_bytes() == b"new"


def test_a_failed_download_is_reported_and_nothing_is_unpacked(monkeypatch, tmp_path):
    host = Host(parts(b"one-", b"two"), {f"{ADDRESS}.002": requests.ConnectionError("connection reset")})
    unpack = MagicMock()
    monkeypatch.setattr(enhance.enhancer, "download_model_at_url", host)
    monkeypatch.setattr(utilities, "extract_into_place", unpack)
    monkeypatch.setattr(utilities.tempfile, "gettempdir", lambda: str(tmp_path))

    result = utilities.download_model({"modelName": "AI GPU Runtime (Torch/CUDA)", "url": ADDRESS}, req_id=3)

    assert result["success"] is False
    assert "Part 2" in result["error"]
    unpack.assert_not_called()
