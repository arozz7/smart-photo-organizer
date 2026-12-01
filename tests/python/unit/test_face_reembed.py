"""Finding saved faces in their photo again and reading their embeddings with the main model."""
import numpy as np

from facelib import face_reembed
from facelib.face_reembed import Detection


def detection(box: list[int], value: float) -> Detection:
    return Detection(box=box, embedding=[value])


def test_each_saved_face_gets_the_embedding_of_the_detection_that_overlaps_it():
    saved = {1: [10, 10, 50, 50], 2: [100, 100, 160, 160]}
    found = [detection([102, 101, 158, 162], 2.0), detection([11, 9, 52, 49], 1.0)]

    result = face_reembed.match_saved_faces(saved, found)

    assert result == {1: [1.0], 2: [2.0]}


def test_a_detection_elsewhere_in_the_photo_is_not_given_to_a_saved_face():
    result = face_reembed.match_saved_faces({1: [10, 10, 50, 50]}, [detection([30, 30, 70, 70], 1.0)])

    assert result == {}


def test_one_detection_serves_only_the_saved_face_it_overlaps_most():
    saved = {1: [10, 10, 50, 50], 2: [14, 10, 54, 50]}

    result = face_reembed.match_saved_faces(saved, [detection([14, 10, 54, 50], 7.0)])

    assert result == {2: [7.0]}


def test_a_face_missed_in_the_whole_photo_is_looked_for_around_its_box():
    image = np.zeros((400, 400, 3), dtype=np.uint8)
    searched: list[tuple[int, int]] = []

    def detect(area: np.ndarray) -> list[Detection]:
        searched.append(area.shape[:2])
        if area.shape[:2] == (400, 400):
            return []
        return [detection([40, 40, 80, 80], 3.0)]  # in the cut-out's own coordinates

    result = face_reembed.reembed_faces(image, {5: [100, 100, 140, 140]}, detect)

    assert result == {5: [3.0]}
    assert searched == [(400, 400), (120, 120)]


def test_a_face_that_is_not_found_is_reported_without_an_embedding():
    image = np.zeros((100, 100, 3), dtype=np.uint8)

    result = face_reembed.reembed_faces(image, {5: [10, 10, 30, 30]}, lambda area: [])

    assert result == {5: None}


def test_a_face_found_in_the_whole_photo_is_not_searched_for_again():
    image = np.zeros((100, 100, 3), dtype=np.uint8)
    calls: list[int] = []

    def detect(area: np.ndarray) -> list[Detection]:
        calls.append(1)
        return [detection([10, 10, 30, 30], 4.0)]

    face_reembed.reembed_faces(image, {5: [10, 10, 30, 30]}, detect)

    assert len(calls) == 1


def test_a_box_outside_the_photo_is_reported_without_an_embedding():
    image = np.zeros((100, 100, 3), dtype=np.uint8)

    result = face_reembed.reembed_faces(image, {5: [500, 500, 540, 540]}, lambda area: [])

    assert result == {5: None}
