import { describe, it, expect } from 'vitest';
import { isEngineUnable } from '../../../../electron/core/services/engineUnable';

describe('errors that are about the engine, not about the photo or face', () => {
    // As the Python engine words them, with the prefixes the app and the engine add.
    it.each([
        'VLM not initialized',
        'VLM failed to initialize',
        'exception:VLM_UNAVAILABLE',
        'AI_MODELS_MISSING: download the models',
        'AI_CRITICAL_FAILURE',
        'Verification Error: CUDA out of memory. Tried to allocate 20.00 MiB',
        'Verification Error: CUDA error: unspecified launch failure',
        'exception:CUDA error: device-side assert triggered',
        'Verification Error: cuDNN error: CUDNN_STATUS_INTERNAL_ERROR',
        'Verification Error: [enforce fail] DefaultCPUAllocator: not enough memory',
        "Verification Error: No module named 'torchvision'",
        'DLL load failed while importing _C',
        'The paging file is too small for this operation to complete. (os error 1455)',
    ])('%s', error => {
        expect(isEngineUnable(error)).toBe(true);
    });

    it.each([
        'Image load failed: cannot identify image file',
        'Image Load Failed',
        'Garbage output after max retries',
        'Verification Error: tile cannot extend outside image',
        'image_load_failed',
        undefined,
    ])('not %s', error => {
        expect(isEngineUnable(error)).toBe(false);
    });
});
