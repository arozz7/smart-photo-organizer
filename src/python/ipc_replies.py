"""Replies the engine writes to the app outside a command's own handler."""

from typing import Any


def error_reply(command: dict[str, Any], error: BaseException) -> dict[str, Any]:
    """Builds the reply for a command that raised.

    Without the request number the app cannot tell which request failed and waits until it times out.

    Args:
        command: The command as received, with its ``type`` and ``payload``.
        error: What was raised.

    Returns:
        The reply. For a photo analysis it also names the photo, so the failure is recorded against it.
    """
    payload = command.get("payload") or {}
    reply: dict[str, Any] = {"error": str(error) or type(error).__name__}
    if payload.get("reqId") is not None:
        reply["reqId"] = payload["reqId"]
    if command.get("type") == "analyze_image":
        reply["type"] = "analysis_result"
        reply["photoId"] = payload.get("photoId")
    return reply
