"""Turning a search query into an embedding: preparing the tokens and answering the command."""
import base64
import os
import sys

import numpy as np
import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../src/python")))

from commands import text_embedding  # noqa: E402
from facelib import search_model, text_embedder, utils  # noqa: E402


class FakeTokenizer:
    """One token per word, ending with the end marker as the real one does."""

    def __init__(self) -> None:
        self.seen: list[str] = []

    def encode(self, text: str):
        self.seen.append(text)
        return type("E", (), {"ids": [10 + i for i, _ in enumerate(text.split())] + [1]})()


class FakeSession:
    def __init__(self) -> None:
        self.seen: list[np.ndarray] = []

    def run(self, names, feeds):
        assert names == ["pooler_output"]
        self.seen.append(feeds["input_ids"])
        return [np.array([[3.0, 4.0]], np.float16)]


def _embedder():
    tokenizer, session = FakeTokenizer(), FakeSession()
    return text_embedder.TextEmbedder(session, tokenizer), session, tokenizer


def test_the_query_is_lowercased_and_padded_to_the_length_the_model_was_trained_with():
    embedder, session, tokenizer = _embedder()

    vector = embedder.embed("A Dog")

    assert tokenizer.seen == ["a dog"]
    assert session.seen[0].shape == (1, 64)
    assert session.seen[0][0][:4].tolist() == [10, 11, 1, 0]
    assert vector.tolist() == pytest.approx([0.6, 0.8])


def test_a_long_query_is_cut_and_still_ends_with_the_end_marker():
    embedder, session, _ = _embedder()

    embedder.embed("word " * 200)

    assert session.seen[0].shape == (1, 64)
    assert session.seen[0][0][-1] == 1


def test_the_command_answers_with_the_vector_as_floats(monkeypatch):
    monkeypatch.setattr(text_embedding, "_embedder", _embedder()[0])

    reply = text_embedding.embed_text({"text": "a dog"}, 4)

    assert reply["model"] == search_model.MODEL_ID
    assert reply["reqId"] == 4
    assert np.frombuffer(base64.b64decode(reply["vector"]), dtype="<f4").tolist() == pytest.approx([0.6, 0.8])


def test_the_command_says_when_the_text_model_has_not_been_downloaded(tmp_path, monkeypatch):
    monkeypatch.setattr(text_embedding, "_embedder", None)
    monkeypatch.setattr(utils, "LIBRARY_PATH", str(tmp_path))

    assert text_embedding.embed_text({"text": "a dog"}, 1)["error"] == "MODEL_MISSING"


def test_the_photo_part_is_enough_for_indexing_and_the_download_offers_what_is_missing(tmp_path, monkeypatch):
    monkeypatch.setattr(utils, "LIBRARY_PATH", str(tmp_path))
    search_model.folder().mkdir(parents=True)
    for name in search_model.VISION_FILES:
        (search_model.folder() / name).write_bytes(b"x")

    card = utils.get_model_status({}, str(tmp_path / "weights"))[search_model.CARD_NAME]

    assert search_model.is_downloaded()
    assert not search_model.is_text_downloaded()
    assert card["exists"] is False
    assert card["size"] == sum(search_model.FILES[name][2] for name in search_model.TEXT_FILES)
