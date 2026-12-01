"""What the engine reports about itself for the Queues page: only what it already knows, without loading anything."""
import sys
from types import SimpleNamespace

import pytest

import enhance
from commands import utilities
from facelib import utils, vlm

GIB = 1024 ** 3


class FakeCuda:
    """The parts of torch.cuda the status uses; remembers whether graphics memory was asked for."""

    def __init__(self, initialized: bool) -> None:
        self.initialized = initialized
        self.memory_asked = False

    def is_available(self) -> bool:
        return True

    def is_initialized(self) -> bool:
        return self.initialized

    def get_device_name(self, _index: int) -> str:
        return "Test GPU"

    def mem_get_info(self) -> tuple[int, int]:
        self.memory_asked = True
        return 6 * GIB, 8 * GIB


@pytest.fixture
def engine(monkeypatch, tmp_path):
    """An engine with a fake torch and nothing loaded; returns the fake graphics card and a status reader."""
    cuda = FakeCuda(initialized=False)
    monkeypatch.setattr(utils, "get_torch", lambda: SimpleNamespace(__version__="9.9", cuda=cuda))
    monkeypatch.setattr(utils, "get_model_status", lambda *args, **kwargs: {})
    monkeypatch.setattr(utils, "AI_RUNTIME_PATH", str(tmp_path / "ai-runtime"))
    monkeypatch.setattr(vlm, "vlm_model", None)
    monkeypatch.setattr(enhance, "load_result", {"state": "not_tried", "reason": None})
    return SimpleNamespace(cuda=cuda, runtime=tmp_path / "ai-runtime",
                           status=lambda: utilities.get_system_status(req_id=1)["status"])


def test_graphics_memory_is_not_asked_for_before_the_card_is_in_use(engine) -> None:
    assert engine.status()["system"]["gpu_memory"] is None
    assert engine.cuda.memory_asked is False


def test_graphics_memory_in_use_once_the_card_is_in_use(engine) -> None:
    engine.cuda.initialized = True

    assert engine.status()["system"]["gpu_memory"] == {"used_bytes": 2 * GIB, "total_bytes": 8 * GIB}


def test_says_whether_the_ai_runtime_folder_is_there(engine) -> None:
    assert engine.status()["system"]["ai_runtime_found"] is False

    engine.runtime.mkdir()

    assert engine.status()["system"]["ai_runtime_found"] is True


def test_a_vision_model_that_is_not_loaded_runs_nowhere(engine) -> None:
    assert engine.status()["vlm"] == {"loaded": False, "device": None, "model": "SmolVLM2-2.2B-Instruct"}


def test_says_where_the_loaded_vision_model_runs(engine, monkeypatch) -> None:
    monkeypatch.setattr(vlm, "vlm_model", SimpleNamespace(device=SimpleNamespace(type="cpu")))

    assert engine.status()["vlm"]["device"] == "cpu"


def test_reports_enhancement_without_loading_its_libraries(engine, monkeypatch) -> None:
    monkeypatch.setattr(enhance, "get_heavy_libs", lambda: pytest.fail("the status must not load anything"))

    assert engine.status()["enhancement"] == {"state": "not_tried", "reason": None}


def test_remembers_why_enhancement_could_not_load(engine, monkeypatch) -> None:
    monkeypatch.setitem(sys.modules, "basicsr.archs.rrdbnet_arch", None)
    monkeypatch.setattr(enhance, "provide_functional_tensor", lambda: None)

    enhance.get_heavy_libs()

    enhancement = engine.status()["enhancement"]
    assert enhancement["state"] == "unavailable"
    assert "basicsr.archs.rrdbnet_arch" in enhancement["reason"]


def test_remembers_that_enhancement_loaded(engine, monkeypatch) -> None:
    monkeypatch.setattr(enhance, "provide_functional_tensor", lambda: None)
    for name, attribute in [("basicsr.archs.rrdbnet_arch", "RRDBNet"), ("realesrgan", "RealESRGANer"), ("gfpgan", "GFPGANer")]:
        monkeypatch.setitem(sys.modules, name, SimpleNamespace(**{attribute: object}))
    monkeypatch.setitem(sys.modules, "torch", SimpleNamespace())

    enhance.get_heavy_libs()

    assert engine.status()["enhancement"] == {"state": "available", "reason": None}
