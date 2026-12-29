import { z } from 'zod';
import { PhotoEmbeddingRepository } from '../../../data/repositories/PhotoEmbeddingRepository';
import { PhotoRepository } from '../../../data/repositories/PhotoRepository';
import { pythonProvider } from '../../../infrastructure/PythonAIProvider';
import { SEARCH_MODEL } from '../searchModel';
import { SemanticSearchService, type SemanticSearchDeps } from './SemanticSearchService';

const TIMEOUT_MS = 120_000;

/** A query vector is 768 floats. */
const VECTOR_BYTES = 768 * 4;

const replySchema = z.object({ model: z.literal(SEARCH_MODEL), vector: z.string() });

export function createSemanticSearchDeps(): SemanticSearchDeps {
    return {
        embedQuery: async text => readQueryReply(await pythonProvider.sendRequest('embed_text', { text }, TIMEOUT_MS)),
        candidateIds: filter => PhotoRepository.getPhotoIds(filter),
        vectors: () => PhotoEmbeddingRepository.vectors(SEARCH_MODEL),
        photosByIds: ids => PhotoRepository.getPhotosByIds(ids),
    };
}

/** The engine's vector as numbers, or an error. */
export function readQueryReply(reply: unknown): { vector?: Float32Array; error?: string } {
    const failure = z.object({ error: z.string() }).safeParse(reply);
    if (failure.success) return { error: failure.data.error };
    const unexpected = { error: 'Unexpected answer from the engine' };
    const parsed = replySchema.safeParse(reply);
    if (!parsed.success) return unexpected;
    const bytes = Buffer.from(parsed.data.vector, 'base64');
    if (bytes.length !== VECTOR_BYTES) return unexpected;
    return { vector: Float32Array.from({ length: bytes.length / 4 }, (_, i) => bytes.readFloatLE(i * 4)) };
}

let service: SemanticSearchService | null = null;

export function getSemanticSearchService(): SemanticSearchService {
    service ??= new SemanticSearchService(createSemanticSearchDeps());
    return service;
}
