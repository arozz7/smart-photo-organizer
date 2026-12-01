"""A face model that cannot work must be reported, never answered with "no face here"."""
from types import SimpleNamespace

import numpy as np
import pytest

from facelib import faces
from facelib.detector import FaceDetector
from facelib.face_reembed import detect_with_engine

PICTURE = np.zeros((40, 80, 3), dtype=np.uint8)


@pytest.fixture(autouse=True)
def detector_without_config(monkeypatch):
    monkeypatch.setattr(FaceDetector, "__init__", lambda self, config=None: None)


def test_says_the_model_could_not_be_loaded(monkeypatch):
    def scan(self, img, mode):
        raise AttributeError("'NoneType' object has no attribute 'get'")

    monkeypatch.setattr(FaceDetector, "scan_multi_scale", scan)
    monkeypatch.setattr(faces, "app", None, raising=False)

    with pytest.raises(RuntimeError, match="AI_CRITICAL_FAILURE"):
        detect_with_engine(PICTURE)


def test_passes_on_any_other_fault_of_a_loaded_model(monkeypatch):
    def scan(self, img, mode):
        raise ValueError("bad picture")

    monkeypatch.setattr(FaceDetector, "scan_multi_scale", scan)
    monkeypatch.setattr(faces, "app", object(), raising=False)

    with pytest.raises(ValueError, match="bad picture"):
        detect_with_engine(PICTURE)


def test_says_so_when_found_faces_come_without_a_description(monkeypatch):
    face = SimpleNamespace(bbox=np.array([1.0, 2.0, 3.0, 4.0]), embedding=None)
    monkeypatch.setattr(FaceDetector, "scan_multi_scale", lambda self, img, mode: [(face, 1280)])

    with pytest.raises(RuntimeError, match="AI_CRITICAL_FAILURE"):
        detect_with_engine(PICTURE)
