"""Photo embeddings for search by description: preparing images, running the model and fetching its file."""
import base64
import hashlib
import os
import sys
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../src/python")))

from commands import image_embedding  # noqa: E402
from facelib import image_embedder, search_model, utils  # noqa: E402


class FakeSession:
    """Answers with each image's channel means, so a test can see what the model was given."""

    def __init__(self, input_type: str = "tensor(float16)") -> None:
        self.input_type = input_type
        self.seen: list[np.ndarray] = []

    def get_inputs(self):
        return [type("I", (), {"name": "pixel_values", "type": self.input_type})()]

    def get_outputs(self):
        return [type("O", (), {"name": n})() for n in ("last_hidden_state", "pooler_output")]

    def run(self, names, feeds):
        assert names == ["pooler_output"]
        x = feeds["pixel_values"]
        self.seen.append(x)
        return [x.mean(axis=(2, 3))]


def _picture(path: Path, colour=(255, 0, 0), size=(40, 20)) -> str:
    Image.new("RGB", size, colour).save(path)
    return str(path)


def test_an_image_is_squashed_to_a_square_and_scaled_to_minus_one_to_one():
    array = image_embedder.prepare(Image.new("RGB", (50, 10), (255, 0, 0)))

    assert array.shape == (3, 224, 224)
    assert array[0].min() == pytest.approx(1.0)
    assert array[1].max() == pytest.approx(-1.0)


def test_vectors_have_length_one_and_the_model_gets_half_precision():
    session = FakeSession()

    vectors = image_embedder.ImageEmbedder(session).embed([np.ones((3, 224, 224), np.float32)])

    assert session.seen[0].dtype == np.float16
    assert np.linalg.norm(vectors[0]) == pytest.approx(1.0, abs=1e-3)


def test_the_preview_is_read_when_there_is_one(tmp_path):
    preview = _picture(tmp_path / "preview.jpg", (0, 255, 0))
    original = _picture(tmp_path / "original.jpg", (255, 0, 0))

    img = image_embedder.load_for_embedding(preview, original)

    assert img.getpixel((0, 0))[1] > 200


def test_the_original_is_read_when_the_preview_is_gone_or_broken(tmp_path):
    original = _picture(tmp_path / "original.jpg", (255, 0, 0))
    broken = tmp_path / "broken.jpg"
    broken.write_bytes(b"not a picture")

    for preview in (None, str(tmp_path / "gone.jpg"), str(broken)):
        assert image_embedder.load_for_embedding(preview, original).getpixel((0, 0))[0] > 200


def test_a_raw_original_is_developed_not_read_as_its_small_embedded_picture(tmp_path, monkeypatch):
    developed = []
    monkeypatch.setattr(image_embedder, "_develop_raw", lambda p: developed.append(p) or Image.new("RGB", (8, 8)))

    image_embedder.load_for_embedding(None, str(tmp_path / "photo.ARW"))

    assert developed == [str(tmp_path / "photo.ARW")]


def test_each_photo_gets_a_vector_and_an_unreadable_one_gets_none(tmp_path, monkeypatch):
    monkeypatch.setattr(image_embedding, "_embedder", image_embedder.ImageEmbedder(FakeSession()))
    good = _picture(tmp_path / "a.jpg")

    reply = image_embedding.embed_images(
        {"items": [{"id": 1, "previewPath": None, "filePath": good},
                   {"id": 2, "previewPath": None, "filePath": str(tmp_path / "missing.jpg")}]},
        7,
    )

    assert reply["model"] == search_model.MODEL_ID
    assert reply["reqId"] == 7
    first, second = reply["results"]
    assert first["id"] == 1
    assert np.frombuffer(base64.b64decode(first["vector"]), dtype="<f2").shape == (3,)
    assert second == {"id": 2, "vector": None}


def test_says_the_model_is_missing_instead_of_failing_every_photo(tmp_path, monkeypatch):
    monkeypatch.setattr(image_embedding, "_embedder", None)
    monkeypatch.setattr(utils, "LIBRARY_PATH", str(tmp_path))

    reply = image_embedding.embed_images({"items": [{"id": 1, "filePath": "x.jpg"}]}, 3)

    assert reply["error"] == "MODEL_MISSING"
    assert reply["results"] == []


def test_the_download_is_kept_only_when_its_checksum_matches(tmp_path, monkeypatch):
    monkeypatch.setattr(utils, "LIBRARY_PATH", str(tmp_path))
    monkeypatch.setattr(search_model, "FILES", {"vision.onnx": ("onnx/vision.onnx", hashlib.sha256(b"right").hexdigest(), 5)})
    monkeypatch.setattr(search_model, "VISION_FILES", ("vision.onnx",))

    def fetch_wrong(url, path, progress):
        Path(path).write_bytes(b"wrong")

    with pytest.raises(search_model.DownloadCorrupted):
        search_model.download(fetch_wrong)
    assert not search_model.is_downloaded()
    assert not (search_model.folder() / "vision.onnx").exists()

    seen = []

    def fetch_right(url, path, progress):
        seen.append(url)
        Path(path).write_bytes(b"right")

    search_model.download(fetch_right)

    assert search_model.is_downloaded()
    assert search_model.REVISION in seen[0]


def test_the_model_is_stored_in_the_library_outside_the_ai_runtime(tmp_path, monkeypatch):
    monkeypatch.setattr(utils, "LIBRARY_PATH", str(tmp_path))

    assert search_model.folder() == tmp_path / "search-models" / search_model.MODEL_ID


def test_the_model_list_offers_the_search_model(tmp_path, monkeypatch):
    monkeypatch.setattr(utils, "LIBRARY_PATH", str(tmp_path))

    card = utils.get_model_status({}, str(tmp_path / "weights"))[search_model.CARD_NAME]

    assert card["exists"] is False
    assert card["localPath"] == str(search_model.folder())


def _fake_runtime(monkeypatch, gpu: str) -> list[tuple[str, str | None]]:
    """A stand-in for onnxruntime. `gpu` says what a GPU load does: 'works', 'falls-back' or 'raises'."""
    loads: list[tuple[str, str | None]] = []

    class Options:
        log_severity_level = 0
        graph_optimization_level = None
        intra_op_num_threads = 0

    class Session:
        def __init__(self, path, sess_options, providers):
            wants_gpu = providers[0] != 'CPUExecutionProvider'
            if wants_gpu and gpu == 'raises':
                raise RuntimeError('cannot load')
            self.provider = providers[0] if wants_gpu and gpu == 'works' else 'CPUExecutionProvider'
            loads.append((self.provider, sess_options.graph_optimization_level))

        def get_providers(self):
            return [self.provider]

    fake = type(sys)('onnxruntime')
    fake.SessionOptions = Options
    fake.InferenceSession = Session
    fake.GraphOptimizationLevel = type('L', (), {'ORT_ENABLE_BASIC': 'basic'})
    fake.get_available_providers = lambda: ['CUDAExecutionProvider', 'CPUExecutionProvider']
    monkeypatch.setitem(sys.modules, 'onnxruntime', fake)
    monkeypatch.setitem(sys.modules, 'torch', type(sys)('torch'))
    return loads


def test_on_the_gpu_the_model_is_fully_optimised(monkeypatch):
    loads = _fake_runtime(monkeypatch, 'works')

    image_embedding._open_session()

    assert loads == [('CUDAExecutionProvider', None)]


@pytest.mark.parametrize('gpu', ['falls-back', 'raises'])
def test_where_the_gpu_cannot_be_used_the_model_is_loaded_for_the_cpu(monkeypatch, gpu):
    loads = _fake_runtime(monkeypatch, gpu)

    session = image_embedding._open_session()

    assert session.get_providers() == ['CPUExecutionProvider']
    assert loads[-1] == ('CPUExecutionProvider', 'basic')
