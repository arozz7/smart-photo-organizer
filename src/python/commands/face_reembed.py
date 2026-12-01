"""The command that reads saved faces again with the main face model."""
import logging
from collections.abc import Callable
from typing import Any

import numpy as np

from facelib import face_reembed, image_ops
from facelib.face_reembed import Detect

logger = logging.getLogger('ai_engine.face_reembed')


def _corners(box: dict[str, float]) -> list[int]:
    return [int(box['x']), int(box['y']), int(box['x'] + box['width']), int(box['y'] + box['height'])]


def _best_frame(img: np.ndarray, orientation: int, saved: dict[int, list[int]],
                detect: Detect) -> dict[int, list[float] | None]:
    """Searches the picture the way it was scanned.

    Scans turn a picture only when told its orientation, which depends on how the photo got into the library. So the
    turned picture is tried as well, and whichever holds more of the saved faces counts.
    """
    best = face_reembed.reembed_faces(img, saved, detect)
    if all(best.values()):
        return best
    turned = image_ops.apply_photo_orientation(img, orientation)
    if turned is img:
        return best
    other = face_reembed.reembed_faces(turned, saved, detect)
    found = sum(1 for value in other.values() if value is not None)
    return other if found > sum(1 for value in best.values() if value is not None) else best


def reembed_faces(payload: dict[str, Any], load_image_cv2_func: Callable[[str], np.ndarray | None],
                  req_id: str | None = None, detect: Detect = face_reembed.detect_with_engine) -> dict[str, Any]:
    """New descriptions for faces already saved for one photo.

    Args:
        payload: ``filePath``, ``orientation`` (EXIF, default 1) and ``faces``: ``{id, box: {x, y, width, height}}``.
        load_image_cv2_func: The engine's picture loader.
        req_id: Request id of the caller.
        detect: Finds the faces in a picture.

    Returns:
        ``faces`` with ``faceId`` and ``descriptor`` (None where the face was not found), or ``error``.
    """
    reply: dict[str, Any] = {"type": "reembed_faces_result", "success": False}
    if req_id:
        reply['reqId'] = req_id
    try:
        saved = {face['id']: _corners(face['box']) for face in payload['faces']}
        img = load_image_cv2_func(payload['filePath'])
        if img is None:
            return {**reply, "error": "image_load_failed"}
        results = _best_frame(img, payload.get('orientation', 1), saved, detect)
    except Exception as error:  # the caller decides whether to try again
        logger.error("Reading faces again failed: %s", error)
        return {**reply, "error": str(error)}
    return {**reply, "success": True,
            "faces": [{"faceId": face_id, "descriptor": value} for face_id, value in results.items()]}
