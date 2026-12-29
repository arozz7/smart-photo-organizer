"""
System utility commands for model downloads and status checks.

This module contains commands for downloading models, checking system status,
and other administrative operations. Extracted from main.py for file size compliance.
"""

import logging
import json
import os
import sys
import tempfile
from pathlib import Path

# Import shared modules
from facelib.atomic_files import extract_into_place
from facelib.runtime_download import fetch_runtime_archive
import facelib.utils as utils
import facelib.faces as faces
import facelib.vlm as vlm
import facelib.vector_store as vector_store
import facelib.search_model as search_model
import enhance
import cv2

logger = logging.getLogger('ai_engine.utilities')


def download_model(payload, req_id=None):
    """
    Download AI models (enhancement models or AI runtime).
    
    Args:
        payload: Command payload with modelName and optional url
        req_id: Request ID for response tracking
    
    Returns:
        dict: Download result with success status and save path
    """
    model_name = payload.get('modelName')
    logger.info(f"Downloading model: {model_name}")
    try:
        def progress_callback(current, total):
            if total > 0:
                pct = (current / total) * 100
                print(json.dumps({
                    "type": "download_progress",
                    "modelName": model_name,
                    "current": current,
                    "total": total,
                    "percent": pct,
                    "reqId": req_id
                }))
                sys.stdout.flush()

        url = payload.get('url', '')

        if url and url.startswith('hf://'):
            # HuggingFace model download via huggingface_hub.
            # Requires prior authentication: huggingface-cli login
            repo_id = url[len('hf://'):]  # e.g. "facebook/sam3"
            from config import AI_CONFIG
            checkpoint_dir = AI_CONFIG.get('segmentation', {}).get(
                'model_checkpoint', 'models/sam3.pt'
            )
            import huggingface_hub
            logger.info(f"Downloading HuggingFace model '{repo_id}' → '{checkpoint_dir}'")
            print(json.dumps({
                "type": "download_progress",
                "modelName": model_name,
                "status": "downloading",
                "message": f"Fetching {repo_id} from HuggingFace...",
                "reqId": req_id
            }))
            sys.stdout.flush()
            huggingface_hub.snapshot_download(
                repo_id=repo_id,
                local_dir=checkpoint_dir,
            )
            # Return early — the unconditional response assignment below
            # is for the AI-Runtime / enhance-model paths only.
            return {
                "type": "download_result",
                "success": True,
                "modelName": model_name,
                "savePath": checkpoint_dir,
                "reqId": req_id,
            }

        elif "AI GPU Runtime" in model_name:
            if not url:
                raise ValueError("No download address was given for the AI runtime")

            temp_zip = os.path.join(tempfile.gettempdir(), "ai-runtime.zip")
            fetch_runtime_archive(url, temp_zip, enhance.enhancer.download_model_at_url, progress_callback)

            logger.info("Extracting AI Runtime...")
            # Signal extraction start to UI
            print(json.dumps({
                "type": "download_progress",
                "modelName": model_name,
                "status": "extracting",
                "reqId": req_id
            }))
            sys.stdout.flush()
            
            extract_into_place(temp_zip, utils.AI_RUNTIME_PATH)
            
            if os.path.exists(temp_zip): os.remove(temp_zip)
            
            # RE-INJECT
            logger.info("Attempting to inject new runtime...")
            if utils.inject_runtime():
                logger.info("Runtime injected. Re-initializing...")
                # 1. Reload Torch (not easy in python without reload, but utils.get_torch might pick it up if sys.path changed)
                # 2. Reset faces app
                faces.app = None
                faces.AI_MODE = "GPU" # Optimistic
            else:
                logger.warning("Runtime injection failed after download.")
        elif model_name == search_model.CARD_NAME:
            saved = search_model.download(enhance.enhancer.download_model_at_url, progress_callback)
            return {"type": "download_result", "success": True, "modelName": model_name, "savePath": str(saved), "reqId": req_id}
        else:
            save_path = enhance.enhancer.download_model_with_progress(model_name, progress_callback)
        
        response = {"type": "download_result", "success": True, "modelName": model_name, "savePath": str(utils.AI_RUNTIME_PATH), "reqId": req_id}
    except Exception as e:
        logger.exception("Download Error")
        response = {"type": "download_result", "success": False, "error": str(e), "reqId": req_id}
    
    return response


def _gpu_memory_in_use(torch_lib) -> dict[str, int] | None:
    """Graphics memory used and total, or None until something has used the card.

    Asking an unused card would create a CUDA context, which itself takes graphics memory.
    """
    try:
        if not (torch_lib and torch_lib.cuda.is_available() and torch_lib.cuda.is_initialized()):
            return None
        free, total = torch_lib.cuda.mem_get_info()
    except Exception as error:
        logger.warning(f"Status Check (graphics memory) failed: {error}")
        return None
    return {'used_bytes': total - free, 'total_bytes': total}


def get_system_status(req_id=None, runtime_url: str | None = None):
    """
    Get comprehensive system status including models, InsightFace, FAISS, VLM, and system info.

    Args:
        req_id:      Request ID for response tracking.
        runtime_url: AI Runtime download address from Electron, shown on the model card.

    Returns:
        dict: System status with all component information
    """
    status = {}
    try:
        torch_lib = utils.get_torch()
        try:
            torch_cuda_ready = bool(torch_lib and torch_lib.cuda.is_available())
        except Exception:
            torch_cuda_ready = False

        # Check Models (Robustly)
        try:
            status['models'] = utils.get_model_status(
                enhance.MODEL_URLS, enhance.WEIGHTS_DIR, runtime_url=runtime_url,
                torch_cuda_ready=torch_cuda_ready
            )
        except Exception as e:
            logger.error(f"Status Check (Models) failed: {e}")
            status['models'] = {"error": str(e)}

        # InsightFace
        status['insightface'] = {
            'loaded': (faces.app is not None),
            'providers': faces.CURRENT_PROVIDERS if faces.CURRENT_PROVIDERS else [],
            'det_thresh': faces.DET_THRESH
        }

        # FAISS
        try:
            status['faiss'] = {
                'loaded': (vector_store.index is not None), 
                'count': vector_store.index.ntotal if vector_store.index else 0,
                'dim': (vector_store.index.d if (vector_store.index and hasattr(vector_store.index, 'd') and vector_store.index.d > 0) else 512) if vector_store.index else 0
            }
        except Exception as e:
            logger.error(f"Status Check (FAISS) failed: {e}")
            status['faiss'] = {'loaded': False, 'error': str(e)}

        # VLM: where it runs is only known (and only meaningful) once it is loaded
        status['vlm'] = {
            'loaded': (vlm.vlm_model is not None),
            'device': getattr(getattr(vlm.vlm_model, 'device', None), 'type', None),
            'model': 'SmolVLM2-2.2B-Instruct'
        }

        # Photo enhancement: what the last load attempt found; asking loads nothing
        status['enhancement'] = dict(enhance.load_result)
        
        # System
        status['system'] = {
            'python': sys.version.split()[0],
            'torch': "Unknown",
            'cuda_available': False,
            'cuda_device': "N/A",
            'onnxruntime': "Unknown",
            'opencv': cv2.__version__ if hasattr(cv2, '__version__') else "Unknown",
            'ai_runtime_path': utils.AI_RUNTIME_PATH,
            'ai_runtime_found': Path(utils.AI_RUNTIME_PATH).is_dir(),
            'gpu_memory': _gpu_memory_in_use(torch_lib),
        }
        try:
            import onnxruntime
            status['system']['onnxruntime'] = onnxruntime.__version__
        except: pass

        try:
            if torch_lib:
                status['system']['torch'] = torch_lib.__version__
                if torch_lib.cuda.is_available():
                    status['system']['cuda_available'] = True
                    status['system']['cuda_device'] = torch_lib.cuda.get_device_name(0)
        except: pass

        response = {"type": "system_status_result", "status": status, "reqId": req_id}
        
    except Exception as e:
         logger.exception("FATAL in get_system_status")
         response = {"type": "system_status_result", "error": str(e), "reqId": req_id}
    
    return response


def get_index_status(req_id=None):
    """
    Get detailed FAISS index status for diagnostics.
    
    Args:
        req_id: Request ID for response tracking
    
    Returns:
        dict: Index status with vector count, dimension, and ID mapping info
    """
    try:
        index_status = {
            'loaded': (vector_store.index is not None),
            'total_vectors': vector_store.index.ntotal if vector_store.index else 0,
            'dimension': vector_store.index.d if vector_store.index else 0,
        }
        
        # Get ID mapping breakdown
        if hasattr(vector_store, 'id_map') and vector_store.id_map:
            index_status['id_map_size'] = len(vector_store.id_map)
            # Sample of IDs in index
            sample_ids = list(vector_store.id_map.values())[:20]
            index_status['sample_face_ids'] = sample_ids
        else:
            index_status['id_map_size'] = 0
            index_status['sample_face_ids'] = []
        
        response = {"type": "index_status_result", "status": index_status, "reqId": req_id}
    except Exception as e:
        logger.error(f"Get index status error: {e}")
        response = {"type": "index_status_result", "error": str(e), "reqId": req_id}
    
    return response
