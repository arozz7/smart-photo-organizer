"""When the enhancement libraries cannot load, the reason must reach the log."""

import logging
import sys

import enhance


def test_a_library_that_cannot_load_is_logged_with_its_reason(mocker, caplog) -> None:
    mocker.patch.dict(sys.modules, {"basicsr.archs.rrdbnet_arch": None})
    mocker.patch.object(enhance, "provide_functional_tensor")

    with caplog.at_level(logging.ERROR):
        libraries = enhance.get_heavy_libs()

    assert libraries == (None, None, None, None)
    assert "basicsr.archs.rrdbnet_arch" in caplog.text
