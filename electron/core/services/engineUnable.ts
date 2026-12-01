/**
 * Errors that are about the engine (no model, no memory, a broken GPU or installation), not about the photo or face that
 * was asked about. Nothing is to be held against the item: it is tried again once the engine can work.
 */
const ENGINE_UNABLE = new RegExp(
    [
        'VLM not initialized', 'VLM failed to initialize', 'VLM_UNAVAILABLE', 'AI_MODELS_MISSING', 'AI_CRITICAL_FAILURE',
        'out of memory', 'not enough memory', 'paging file', 'CUDA', 'cuDNN', 'No module named', 'DLL load failed',
    ].join('|'),
    'i',
);

export function isEngineUnable(error: unknown): boolean {
    return ENGINE_UNABLE.test(String(error));
}
