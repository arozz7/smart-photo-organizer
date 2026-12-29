import { z } from 'zod';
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
            return readEmbeddingReply(reply, new Set(photos.map(photo => photo.id)));
        },
        save: embeddings => PhotoEmbeddingRepository.save(SEARCH_MODEL, embeddings),
        isBusy: () => AppStateRepository.isScanActive() || AppStateRepository.isAIProcessingActive(),
        shouldAbort: () => AppStateRepository.isShutdownRequested(),
        now: () => Date.now(),
    };
}

/** A vector is 768 half floats. */
const VECTOR_BYTES = 1536;

const replySchema = z.object({
    model: z.literal(SEARCH_MODEL),
    results: z.array(z.object({ id: z.number().int(), vector: z.string().nullable() })),
});

/** Turns the engine's answer into vectors. Another model, another shape or a photo that was not asked for is an error. */
export function readEmbeddingReply(reply: unknown, asked: ReadonlySet<number>): EmbeddingReply {
    const failure = z.object({ error: z.string() }).safeParse(reply);
    if (failure.success) return { results: [], error: failure.data.error };
    const unexpected: EmbeddingReply = { results: [], error: 'Unexpected answer from the engine' };
    const parsed = replySchema.safeParse(reply);
    if (!parsed.success) return unexpected;
    const results = parsed.data.results.map(({ id, vector }) => ({ id, vector: vector === null ? null : Buffer.from(vector, 'base64') }));
    const wrong = results.some(({ id, vector }) => !asked.has(id) || (vector !== null && vector.length !== VECTOR_BYTES));
    return wrong ? unexpected : { results };
}
