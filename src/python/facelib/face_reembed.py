"""Finds saved faces in their photo again and reads their embeddings with the main face model."""
from collections.abc import Callable
from dataclasses import dataclass

import numpy as np

# How much a new detection and a saved box must overlap (intersection over union) to be the same face.
MIN_OVERLAP = 0.5
# A face missed in the whole photo is searched for in its box widened by this share of its size on every side.
SEARCH_MARGIN = 1.0


@dataclass(frozen=True)
class Detection:
    """A face found in a picture: its saved-style box [x1, y1, x2, y2] and the model's embedding."""

    box: list[int]
    embedding: list[float]


Detect = Callable[[np.ndarray], list[Detection]]


def overlap(a: list[int], b: list[int]) -> float:
    """Intersection over union of two [x1, y1, x2, y2] boxes."""
    width = max(0, min(a[2], b[2]) - max(a[0], b[0]))
    height = max(0, min(a[3], b[3]) - max(a[1], b[1]))
    shared = width * height
    union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - shared
    return shared / union if union > 0 else 0.0


def match_saved_faces(saved: dict[int, list[int]], found: list[Detection],
                      min_overlap: float = MIN_OVERLAP) -> dict[int, list[float]]:
    """Pairs saved faces with detections, best overlap first; each side is used once."""
    pairs = sorted(((overlap(box, detection.box), face_id, index)
                    for face_id, box in saved.items() for index, detection in enumerate(found)), reverse=True)
    result: dict[int, list[float]] = {}
    used: set[int] = set()
    for share, face_id, index in pairs:
        if share < min_overlap:
            break
        if face_id in result or index in used:
            continue
        result[face_id] = found[index].embedding
        used.add(index)
    return result


def _search_around(img: np.ndarray, box: list[int], detect: Detect) -> list[float] | None:
    """Looks for one face in the area around its saved box."""
    x1, y1, x2, y2 = box
    margin_x = int((x2 - x1) * SEARCH_MARGIN)
    margin_y = int((y2 - y1) * SEARCH_MARGIN)
    left, top = max(0, x1 - margin_x), max(0, y1 - margin_y)
    area = img[top:max(0, min(img.shape[0], y2 + margin_y)), left:max(0, min(img.shape[1], x2 + margin_x))]
    if area.size == 0:
        return None
    local = [x1 - left, y1 - top, x2 - left, y2 - top]
    return match_saved_faces({0: local}, detect(area)).get(0)


def reembed_faces(img: np.ndarray, saved: dict[int, list[int]], detect: Detect) -> dict[int, list[float] | None]:
    """The new embedding of each saved face, or None where the face is not found again.

    Args:
        img: The photo, upright as it was when the boxes were saved.
        saved: Face id to saved box [x1, y1, x2, y2].
        detect: Finds the faces in a picture.
    """
    found = match_saved_faces(saved, detect(img))
    return {face_id: found[face_id] if face_id in found else _search_around(img, box, detect)
            for face_id, box in saved.items()}


def detect_with_engine(img: np.ndarray) -> list[Detection]:
    """Faces in a picture from the main model, searched as widely as the thorough scan does."""
    from facelib import faces, image_ops
    from facelib.detector import FaceDetector

    try:
        found = FaceDetector().scan_multi_scale(img, 'MACRO')
    except Exception as error:
        if getattr(faces, 'app', None) is None:
            raise RuntimeError('AI_CRITICAL_FAILURE: the face model could not be loaded') from error
        raise

    detections: list[Detection] = []
    for face, _scale in found:
        if getattr(face, 'embedding', None) is None:
            raise RuntimeError('AI_CRITICAL_FAILURE: the face model gives no description of the faces it finds')
        pose = getattr(face, 'pose', None)
        frame = image_ops.face_frame(face.bbox.astype(int).tolist(), getattr(face, 'kps', None),
                                     None if pose is None else float(pose[1]), img.shape[1], img.shape[0])
        detections.append(Detection(box=frame, embedding=face.embedding.tolist()))
    return detections
