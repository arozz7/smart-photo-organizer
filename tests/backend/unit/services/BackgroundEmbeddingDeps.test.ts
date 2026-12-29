import { describe, it, expect, vi } from 'vitest';

vi.mock('../../../../electron/data/repositories/AppStateRepository', () => ({ AppStateRepository: {} }));
vi.mock('../../../../electron/data/repositories/PhotoEmbeddingRepository', () => ({ PhotoEmbeddingRepository: {} }));
vi.mock('../../../../electron/infrastructure/PythonAIProvider', () => ({ pythonProvider: {} }));
vi.mock('../../../../electron/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import { readEmbeddingReply } from '../../../../electron/core/services/BackgroundEmbeddingDeps';
import { SEARCH_MODEL } from '../../../../electron/core/services/searchModel';

const vector = Buffer.alloc(1536, 1);
const answer = (results: unknown) => ({ model: SEARCH_MODEL, results });

describe('readEmbeddingReply', () => {
    it('decodes the vectors and keeps the unreadable photos', () => {
        const reply = readEmbeddingReply(answer([{ id: 1, vector: vector.toString('base64') }, { id: 2, vector: null }]), new Set([1, 2]));

        expect(reply).toEqual({ results: [{ id: 1, vector }, { id: 2, vector: null }] });
    });

    it('passes on the error of the engine', () => {
        expect(readEmbeddingReply({ error: 'MODEL_MISSING' }, new Set())).toEqual({ results: [], error: 'MODEL_MISSING' });
    });

    it.each([
        ['another model', { model: 'another', results: [] }],
        ['no answer', null],
        ['a vector of the wrong length', answer([{ id: 1, vector: Buffer.from([1, 2]).toString('base64') }])],
        ['a photo that was not asked for', answer([{ id: 9, vector: null }])],
    ])('rejects %s', (_case, reply) => {
        expect(readEmbeddingReply(reply, new Set([1]))).toEqual({ results: [], error: 'Unexpected answer from the engine' });
    });
});
