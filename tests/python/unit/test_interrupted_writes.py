"""A write cut off part way must leave nothing that looks complete: no half index, model or runtime."""

import os
import zipfile

import numpy as np
import pytest

import enhance
from facelib import vector_store
from facelib.atomic_files import extract_into_place, replacing


def read(path):
    with open(path, "rb") as handle:
        return handle.read()


def write(path, content: bytes):
    with open(path, "wb") as handle:
        handle.write(content)


def test_replaces_a_file_only_when_the_write_finished(tmp_path):
    target = tmp_path / "data.bin"
    write(target, b"old")

    with replacing(str(target)) as temporary:
        write(temporary, b"new")
        assert read(target) == b"old"

    assert read(target) == b"new"
    assert os.listdir(tmp_path) == ["data.bin"]


def test_keeps_the_old_file_when_the_write_fails(tmp_path):
    target = tmp_path / "data.bin"
    write(target, b"old")

    with pytest.raises(RuntimeError):
        with replacing(str(target)) as temporary:
            write(temporary, b"half")
            raise RuntimeError("cut off")

    assert read(target) == b"old"
    assert os.listdir(tmp_path) == ["data.bin"]


def test_keeps_the_saved_index_when_saving_it_again_fails(tmp_path, mocker):
    mocker.patch("facelib.vector_store.index_file", str(tmp_path / "vectors.index"))
    mocker.patch("facelib.vector_store.id_map_file", str(tmp_path / "id_map.pkl"))
    vector_store.index, vector_store.id_map = None, {}
    vector_store.add_vectors([np.eye(512)[0]], [1])
    vector_store.save_faiss()
    saved = read(tmp_path / "vectors.index"), read(tmp_path / "id_map.pkl")
    vector_store.add_vectors([np.eye(512)[1]], [2])
    mocker.patch("pickle.dump", side_effect=OSError("disk full"))

    with pytest.raises(OSError):
        vector_store.save_faiss()

    assert (read(tmp_path / "vectors.index"), read(tmp_path / "id_map.pkl")) == saved
    assert sorted(os.listdir(tmp_path)) == ["id_map.pkl", "vectors.index"]


def fake_response(mocker, chunks):
    response = mocker.Mock(headers={"content-length": "8"})
    response.iter_content.return_value = chunks
    mocker.patch("enhance.requests.get", return_value=response)


def test_a_download_that_stops_is_not_taken_for_the_model(tmp_path, mocker):
    def chunks():
        yield b"half"
        raise ConnectionError("lost")

    fake_response(mocker, chunks())
    target = tmp_path / "model.pth"

    with pytest.raises(ConnectionError):
        enhance.enhancer.download_model_at_url("https://example.invalid/m", str(target))

    assert os.listdir(tmp_path) == []


def test_a_download_shorter_than_announced_is_not_taken_for_the_model(tmp_path, mocker):
    fake_response(mocker, [b"half"])

    with pytest.raises(IOError):
        enhance.enhancer.download_model_at_url("https://example.invalid/m", str(tmp_path / "model.pth"))

    assert os.listdir(tmp_path) == []


def test_a_complete_download_is_kept(tmp_path, mocker):
    fake_response(mocker, [b"half", b"rest"])
    target = tmp_path / "model.pth"

    enhance.enhancer.download_model_at_url("https://example.invalid/m", str(target))

    assert read(target) == b"halfrest"


def runtime_zip(tmp_path):
    archive = tmp_path / "runtime.zip"
    with zipfile.ZipFile(archive, "w") as zipped:
        zipped.writestr("lib/site-packages/a.py", "a = 1")
        zipped.writestr("bin/b.dll", "b")
    return str(archive)


def test_the_runtime_appears_only_once_it_is_unpacked(tmp_path, mocker):
    target = tmp_path / "ai-runtime"
    mocker.patch("zipfile.ZipFile.extractall", side_effect=OSError("disk full"))

    with pytest.raises(OSError):
        extract_into_place(runtime_zip(tmp_path), str(target))

    assert not target.exists()


def test_unpacks_a_new_runtime_and_adds_to_an_existing_one(tmp_path):
    target = tmp_path / "ai-runtime"
    archive = runtime_zip(tmp_path)

    extract_into_place(archive, str(target))
    write(target / "kept.txt", b"kept")
    extract_into_place(archive, str(target))

    assert (target / "lib" / "site-packages" / "a.py").exists()
    assert (target / "kept.txt").exists()
    assert sorted(os.listdir(tmp_path)) == ["ai-runtime", "runtime.zip"]
