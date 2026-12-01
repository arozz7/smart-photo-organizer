# Removing the second face model (0.8.45)

## Why
- Faces with a blur score below 50 got their embedding from a second model (AdaFace), stored in the same column as the main model's and compared with it directly. The two cannot be compared. Measured read-only on one library: such faces resembled confirmed people no more than random vectors do.
- The licence of the model's code does not name its weights, and we found no statement that they may be republished.

## Changes
- Every face now gets the main model's embedding (`facelib/detector.py`).
- Removed `facelib/adaface.py`, its start-up loading, its settings, its status card and download option, the setup guide, and the unused `facelib/adaface_embedding.py` and `get_adaptive_embedding` in `commands/scan.py`.
- The runtime packer takes only the SAM 3 weights from the staged `models/` folder (`scripts/lib/runtime-archive.cjs`). Removed `scripts/clean_onnx_metadata.py` and the private-notes check, which existed for that model file alone; no model file of that kind is packed any more.
- Moved the box a face is saved with from `FaceDetector._format_results` to `image_ops.face_frame`, and the three copies of the orientation code to `image_ops.apply_photo_orientation`. `FaceDetector._scan_multi_scale` is now `scan_multi_scale`.

## Behaviour
- New scans: blurry faces can be compared with every other face.
- Faces scanned before this change keep the second model's embedding until they are read again.
- A model file left on disk is no longer used. Nothing deletes it.

## Correction, found before the runtime was repacked
- The packer above also left out the seven settings and word-list files SAM 3 loads on a machine without a CUDA card (`config.json`, `processor_config.json`, the tokenizer files). SAM 3 would have failed there after a new install. No runtime was published in that state.
- It now takes the SAM 3 weights and those files by name; anything else in `models/` still stays out. The one-model-folder test expects them.

## Tests
- New: `tests/python/unit/test_detector_embedding.py`, orientation and frame tests in `test_image_ops.py`, the one-model-folder test in `runtimeArchive.test.ts`.
- Removed: `tests/python/unit/test_clean_onnx_metadata.py`.
