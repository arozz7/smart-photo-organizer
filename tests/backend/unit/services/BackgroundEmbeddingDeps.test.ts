import { describe, it, expect, vi } from 'vitest';

vi.mock('../../../../electron/data/repositories/AppStateRepository', () => ({ AppStateRepository: {} }));
vi.mock('../../../../electron/data/repositories/PhotoEmbeddingRepository', () => ({ PhotoEmbeddingRepository: {} }));
vi.mock('../../../../electron/infrastructure/PythonAIProvider', () => ({ pythonProvider: {} }));
vi.mock('../../../../electron/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import { readEmbeddingReply } from '../../../../electron/core/services/BackgroundEmbeddingDeps';
import { SEARCH_MODEL } from '../../../../electron/core/services/searchModel';

describe('readEmbeddingReply', () => {
    it('decodes the vectors and keeps the unreadable photos', () => {
        const reply = readEmbeddingReply({ model: SEARCH_MODEL, results: [{ id: 1, vector: Buffer.from([1, 2]).toString('base64') }, { id: 2, vector: null }] });

        expect(reply).toEqual({ results: [{ id: 1, vector: Buffer.from([1, 2]) }, { id: 2, vector: null }] });
    });

    it.each([
        [{ error: 'MODEL_MISSING' }, 'MODEL_MISSING'],
        [{ model: 'another', results: [] }, 'Unexpected answer from the engine'],
        [null, 'Unexpected answer from the engine'],
    ])('reports %o as an error', (reply, error) => {
        expect(readEmbeddingReply(reply)).toEqual({ results: [], error });
    });
});
