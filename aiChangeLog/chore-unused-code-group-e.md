# Unused code sweep, group E: Python engine

Removed engine commands the app never sends: `health_check`, `save_index` (the app uses `save_vector_index`), `add_to_index`,
`add_faces_to_vector_index`, `get_mean_embedding`, `extract_age` (with `face_analysis.extract_age`).
Removed helpers nothing calls: `enhance._download_model`, `faces.clear_model_cache`, `faces.calculate_mean_embedding`,
`utils.get_transformers`, the `cleanup` method of the SAM 3 providers and of the provider base class.
Removed files: `src/python/test_refactor.py`, `src/python/verify_insightface_gpu.py` (the other files named in the plan were already gone).

Web server mode of the engine (decision 1, approved): removed `src/python/api` (server, routes, auth middleware), the `API_MODE=http`
start-up branch, the app's fallback to it in `PythonAIProvider` (`checkStandaloneBackend`, `sendHttpRequest`) and the `fastapi` and
`uvicorn` requirements, with the tests that only covered it (`test_api.py`, `test_segment_api.py`; the segmentation providers keep
their own tests).

Tests removed with the code: health check, add-to-index, mean-embedding tests.
Python: 337 passed. Not removed: `vector_store.add_vectors` is now only used by a test that prepares an index; left for a later look.
The engine is rebuilt once at the end of the sweep (with the built app), not per group.
