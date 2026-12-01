"""The app (Electron) is the only place that knows the AI runtime's download address; the engine never invents one."""
import os
import sys
from unittest.mock import MagicMock

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../src/python")))

import enhance  # noqa: E402
from commands import utilities  # noqa: E402
from facelib import utils  # noqa: E402

RUNTIME = "AI GPU Runtime (Torch/CUDA)"


def test_a_runtime_download_without_an_address_fails_and_fetches_nothing(monkeypatch):
    fetch = MagicMock(side_effect=OSError("offline"))  # failing, so a fetch can never loop over parts
    monkeypatch.setattr(enhance.enhancer, "download_model_at_url", fetch)

    result = utilities.download_model({"modelName": RUNTIME}, req_id=7)

    assert result["success"] is False
    assert "address" in result["error"].lower()
    assert result["reqId"] == 7
    fetch.assert_not_called()


def test_a_runtime_download_starts_with_the_first_part_of_the_given_address(monkeypatch):
    asked = []

    def fetch(url, path, progress):
        asked.append(url)
        raise OSError("offline")

    monkeypatch.setattr(enhance.enhancer, "download_model_at_url", fetch)

    utilities.download_model({"modelName": RUNTIME, "url": "https://example.test/rt.zip"})

    assert asked[0] == "https://example.test/rt.zip.001"


def test_the_runtime_card_shows_no_address_when_none_was_given(monkeypatch, tmp_path):
    monkeypatch.setenv("LIBRARY_PATH", str(tmp_path))

    card = utils.get_model_status({}, str(tmp_path / "weights"))[RUNTIME]

    assert card["url"] == ""
