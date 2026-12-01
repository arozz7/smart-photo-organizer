"""Lets basicsr 1.4.2, which has no newer release, load with current versions of torchvision."""

import importlib.util
import sys
import types

REMOVED_MODULE = "torchvision.transforms.functional_tensor"


def provide_functional_tensor() -> None:
    """Supplies the module basicsr imports and torchvision removed (in 0.17). Call it before importing basicsr.

    Raises:
        ImportError: torchvision is not installed or cannot be loaded.
    """
    if REMOVED_MODULE in sys.modules or importlib.util.find_spec(REMOVED_MODULE) is not None:
        return
    from torchvision.transforms.functional import rgb_to_grayscale

    module = types.ModuleType(REMOVED_MODULE)
    module.rgb_to_grayscale = rgb_to_grayscale
    sys.modules[REMOVED_MODULE] = module
