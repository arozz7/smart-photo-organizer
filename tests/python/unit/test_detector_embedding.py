"""Every face gets the main model's embedding, so that all stored embeddings can be compared with each other."""
import sys
from types import SimpleNamespace

import numpy as np

from facelib import image_ops
from facelib.detector import FaceDetector


def test_a_blurry_face_keeps_the_main_models_embedding(monkeypatch):
    # Its own settings: other test files replace the settings module for the whole run.
    settings = SimpleNamespace(AI_CONFIG={"face_detection": {"score_threshold_strict": 0.6}})
    monkeypatch.setitem(sys.modules, "config", settings)
    monkeypatch.setattr(image_ops, "estimate_blur", lambda *args, **kwargs: 30.0)
    monkeypatch.setattr(image_ops, "estimate_sharpness_tenengrad", lambda *args, **kwargs: 100.0)
    face = SimpleNamespace(bbox=np.array([50.0, 50.0, 250.0, 250.0]), det_score=0.9,
                           embedding=np.array([3.0, 4.0]), kps=None, pose=None, age=None)
    image = np.zeros((400, 400, 3), dtype=np.uint8)

    result = FaceDetector()._format_results(image, [(face, 640)], "FAST")

    assert result[0]["descriptor"] == [3.0, 4.0]
