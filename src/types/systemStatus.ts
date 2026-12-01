/** What the AI engine answers to `get_system_status` (src/python/commands/utilities.py). */
export interface SystemStatus {
    insightface: {
        loaded: boolean
        providers?: string[]
        det_thresh?: number
    }
    faiss: {
        loaded: boolean
        count?: number
        dim?: number
    }
    vlm: {
        loaded: boolean
        /** Where the loaded model runs; null while it is not loaded. */
        device: string | null
        model: string
    }
    enhancement: {
        /** 'not_tried' until photo enhancement has been used once since the engine started. */
        state: 'not_tried' | 'available' | 'unavailable'
        reason: string | null
    }
    system: {
        python: string
        torch: string
        cuda_available: boolean
        cuda_device: string
        onnxruntime: string
        opencv: string
        ai_runtime_path: string
        ai_runtime_found: boolean
        /** Graphics memory; null until the engine has used the graphics card. */
        gpu_memory: { used_bytes: number; total_bytes: number } | null
    }
}
