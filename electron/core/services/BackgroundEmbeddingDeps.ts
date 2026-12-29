import { AppStateRepository } from '../../data/repositories/AppStateRepository';
import { PhotoEmbeddingRepository } from '../../data/repositories/PhotoEmbeddingRepository';
import { pythonProvider } from '../../infrastructure/PythonAIProvider';
import { BACKGROUND } from '../interfaces/IAIProvider';
import { BackgroundEmbeddingService } from './BackgroundEmbeddingService';
import type { EmbeddingBackfillDeps, EmbeddingReply } from './EmbeddingBackfill';
import { SEARCH_MODEL } from './searchModel';

const TIMEOUT_MS = 180_000;

/** The indexing service wired to the library and the engine. */
export function createBackgroundEmbeddingService(): BackgroundEmbeddingService {
    return new BackgroundEmbeddingService(createEmbeddingDeps());
}

export function createEmbeddingDeps(): EmbeddingBackfillDeps {
    return {
        fetchBatch: (skip, limit) => PhotoEmbeddingRepository.getPhotosNeedingEmbedding(SEARCH_MODEL, skip, limit),
        embed: async photos => {
            const reply = await pythonProvider.sendRequest('embed_images', { items: photos }, TIMEOUT_MS, BACKGROUND);
            return readEmbeddingReply(reply);
        },
        save: embeddings => PhotoEmbeddingRepository.save(SEARCH_MODEL, embeddings),
        isBusy: () => AppStateRepository.isScanActive() || AppStateRepository.isAIProcessingActive(),
        shouldAbort: () => AppStateRepository.isShutdownRequested(),
        now: () => Date.now(),
    };
}

/** Turns the engine's answer into vectors. An answer from another model, or of another shape, is an error. */
export function readEmbeddingReply(reply: { error?: string; model?: string; results?: { id: number; vector: string | null }[] } | null): EmbeddingReply {
    if (reply?.error) return { results: [], error: reply.error };
    if (reply?.model !== SEARCH_MODEL || !Array.isArray(reply.results)) return { results: [], error: 'Unexpected answer from the engine' };
    return { results: reply.results.map(({ id, vector }) => ({ id, vector: vector ? Buffer.from(vector, 'base64') : null })) };
}
