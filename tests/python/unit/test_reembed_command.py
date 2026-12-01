"""The engine command that reads saved faces again with the main model."""
import numpy as np

from commands.face_reembed import reembed_faces
from facelib.face_reembed import Detection

BOX = {"x": 5, "y": 6, "width": 10, "height": 12}


def payload(**extra):
    return {"filePath": "photo.jpg", "faces": [{"id": 7, "box": BOX}], **extra}


def run(image, detect, **extra):
    return reembed_faces(payload(**extra), lambda path: image, "r1", detect=detect)


def test_answers_with_the_new_description_of_each_saved_face():
    image = np.zeros((40, 80, 3), dtype=np.uint8)

    reply = run(image, lambda area: [Detection(box=[5, 6, 15, 18], embedding=[1.5])])

    assert reply == {"type": "reembed_faces_result", "success": True, "reqId": "r1",
                     "faces": [{"faceId": 7, "descriptor": [1.5]}]}


def test_looks_at_the_turned_picture_when_the_boxes_belong_to_it():
    image = np.zeros((20, 40, 3), dtype=np.uint8)  # sideways: orientation 6 means it was scanned upright, 40 by 20

    def detect(area: np.ndarray) -> list[Detection]:
        upright = area.shape[:2] == (40, 20)
        return [Detection(box=[5, 6, 15, 18], embedding=[2.0])] if upright else []

    reply = run(image, detect, orientation=6)

    assert reply["faces"] == [{"faceId": 7, "descriptor": [2.0]}]


def test_keeps_the_picture_as_loaded_when_that_is_where_the_faces_are():
    image = np.zeros((40, 80, 3), dtype=np.uint8)
    image[0, 0] = 255

    def detect(area: np.ndarray) -> list[Detection]:
        as_loaded = area[0, 0, 0] == 255
        return [Detection(box=[5, 6, 15, 18], embedding=[3.0])] if as_loaded else []

    reply = run(image, detect, orientation=3)

    assert reply["faces"] == [{"faceId": 7, "descriptor": [3.0]}]


def test_says_which_faces_were_not_found():
    reply = run(np.zeros((40, 80, 3), dtype=np.uint8), lambda area: [])

    assert reply["success"] is True
    assert reply["faces"] == [{"faceId": 7, "descriptor": None}]


def test_reports_a_picture_that_cannot_be_loaded():
    reply = run(None, lambda area: [])

    assert reply == {"type": "reembed_faces_result", "success": False, "reqId": "r1", "error": "image_load_failed"}


def test_reports_a_fault_instead_of_answering_that_nothing_was_found():
    def detect(area: np.ndarray) -> list[Detection]:
        raise RuntimeError("CUDA out of memory")

    reply = run(np.zeros((40, 80, 3), dtype=np.uint8), detect)

    assert reply["success"] is False
    assert "out of memory" in reply["error"]
