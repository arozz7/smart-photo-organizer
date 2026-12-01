"""Photo enhancement with the real libraries: a mocked import cannot show that they still load."""

import importlib.util
import subprocess
import sys
from pathlib import Path

import pytest

ENGINE_DIR = Path(__file__).resolve().parents[3] / "src" / "python"

pytestmark = pytest.mark.skipif(
    any(importlib.util.find_spec(name) is None for name in ("torch", "basicsr", "realesrgan", "gfpgan")),
    reason="the enhancement libraries are not installed",
)

# A separate process: other tests put stand-ins for torch and friends into sys.modules.
SCRIPT = """
import enhance
network, upsampler, face_restorer, torch = enhance.get_heavy_libs()
assert network is not None, "the enhancement libraries did not load"
model = network(num_in_ch=3, num_out_ch=3, num_feat=64, num_block=1, num_grow_ch=32, scale=4)
with torch.no_grad():
    print(tuple(model.eval()(torch.zeros(1, 3, 16, 16)).shape))
"""


def test_the_enhancement_libraries_load_with_the_installed_versions() -> None:
    result = subprocess.run(
        [sys.executable, "-c", SCRIPT], cwd=ENGINE_DIR, capture_output=True, text=True, timeout=240, check=False
    )

    assert result.returncode == 0, result.stderr[-2000:]
    assert result.stdout.strip().endswith("(1, 3, 64, 64)")
