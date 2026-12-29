import pytest
from unittest.mock import MagicMock, patch
from facelib import vlm

def test_init_vlm_skips_if_loaded(mocker):
    mocker.patch('facelib.vlm.vlm_model', MagicMock())
    with patch('facelib.vlm.logger') as mock_logger:
        vlm.init_vlm()
        # Should not log "Initializing SmolVLM..."
        assert not any("Initializing SmolVLM" in str(args) for args in mock_logger.info.call_args_list)
