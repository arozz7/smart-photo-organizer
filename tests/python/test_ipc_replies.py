"""A command that raises must still be answered in a way that ends the app's request."""

from ipc_replies import error_reply


def test_names_the_request_it_answers():
    reply = error_reply({"type": "cluster_faces", "payload": {"reqId": 7}}, ValueError("bad input"))

    assert reply == {"error": "bad input", "reqId": 7}


def test_a_failed_photo_analysis_says_which_photo():
    command = {"type": "analyze_image", "payload": {"reqId": 8, "photoId": 41}}

    reply = error_reply(command, RuntimeError("CUDA out of memory"))

    assert reply == {"type": "analysis_result", "photoId": 41, "error": "CUDA out of memory", "reqId": 8}


def test_the_error_is_never_empty():
    reply = error_reply({"type": "analyze_image", "payload": {"reqId": 9, "photoId": 1}}, MemoryError())

    assert reply["error"] == "MemoryError"


def test_a_command_without_a_payload():
    assert error_reply({"type": "ping"}, ValueError("x")) == {"error": "x"}
