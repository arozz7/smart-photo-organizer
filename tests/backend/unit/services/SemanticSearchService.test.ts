import { describe, it, expect, vi } from 'vitest';
import { SemanticSearchService, type SemanticSearchDeps } from '../../../../electron/core/services/search/SemanticSearchService';
import { readQueryReply } from '../../../../electron/core/services/search/semanticSearchDeps';
import { halfFloatScorer } from '../../../../electron/core/services/search/halfFloat';

/** A vector of two half floats: 1 is 0x3C00, 0.5 is 0x3800, 0 is 0, -1 is 0xBC00. */
const half = (a: number, b: number) => Buffer.from(new Uint16Array([a, b]).buffer);
const vectors = [
    { photoId: 1, vector: half(0x3800, 0) },      // 0.5
    { photoId: 2, vector: half(0x3c00, 0) },      // 1
    { photoId: 3, vector: half(0xbc00, 0) },      // -1
];

function setup(over: Partial<SemanticSearchDeps> = {}) {
    const deps: SemanticSearchDeps = {
        embedQuery: vi.fn(async () => ({ vector: new Float32Array([1, 0]) })),
        candidateIds: vi.fn(() => [1, 2, 3, 4]),
        vectors: vi.fn(() => vectors),
        photosByIds: ids => ids.map(id => ({ id })),
        ...over,
    };
    return { service: new SemanticSearchService(deps), deps };
}

describe('halfFloatScorer', () => {
    it('gives the dot product of a query with a stored half float vector', () => {
        expect(halfFloatScorer(new Float32Array([2, 4]))(half(0x3c00, 0x3800))).toBe(4);
    });

    it('scores a vector of another length as no match at all', () => {
        expect(halfFloatScorer(new Float32Array([1, 0, 0]))(half(0x3c00, 0))).toBe(-Infinity);
    });
});

describe('SemanticSearchService', () => {
    it('ranks the photos the filters allow by how well they match, and counts those not indexed yet', async () => {
        const { service, deps } = setup();

        const answer = await service.search({ description: 'a dog', year: 2024 }, 10, 0);

        expect(answer).toEqual({ photos: [{ id: 2 }, { id: 1 }, { id: 3 }], total: 3, unindexed: 1 });
        expect(deps.embedQuery).toHaveBeenCalledWith('a dog');
        expect(deps.candidateIds).toHaveBeenCalledWith({ year: 2024 });
    });

    it('leaves out photos the filters exclude, although they are indexed', async () => {
        const { service } = setup({ candidateIds: () => [1, 3] });

        expect((await service.search({ description: 'a dog' }, 10, 0)).photos).toEqual([{ id: 1 }, { id: 3 }]);
    });

    it('gives the ranking in pages, turning the same words into a vector only once', async () => {
        const { service, deps } = setup();

        const first = await service.search({ description: 'a dog' }, 2, 0);
        const second = await service.search({ description: 'a dog' }, 2, 2);

        expect([...first.photos, ...second.photos]).toEqual([{ id: 2 }, { id: 1 }, { id: 3 }]);
        expect(deps.embedQuery).toHaveBeenCalledTimes(1);
    });

    it('ranks again for a first page, not for later ones', async () => {
        const { service, deps } = setup();

        await service.search({ description: 'a dog' }, 2, 0);
        await service.search({ description: 'a dog' }, 2, 2);
        await service.search({ description: 'a dog' }, 2, 0);

        expect(deps.vectors).toHaveBeenCalledTimes(2);
    });

    // The engine bridge rejects with the error text of a reply.
    it('knows a missing model from a rejected request', async () => {
        const { service } = setup({ embedQuery: () => Promise.reject('MODEL_MISSING') });

        expect((await service.search({ description: 'a dog' }, 10, 0)).problem).toBe('no-model');
    });

    it.each([['MODEL_MISSING', 'no-model'], ['the engine stopped', 'failed']])('says why nothing was searched (%s)', async (error, problem) => {
        const { service, deps } = setup({ embedQuery: vi.fn(async () => ({ error })) });

        expect(await service.search({ description: 'a dog' }, 10, 0)).toEqual({ photos: [], total: 0, unindexed: 0, problem });
        expect(deps.vectors).not.toHaveBeenCalled();
    });
});

describe('readQueryReply', () => {
    const vector = Buffer.from(new Float32Array(768).fill(0.5).buffer).toString('base64');

    it('reads the vector of the engine\'s answer', () => {
        const { vector: read } = readQueryReply({ type: 'embed_text_result', model: 'siglip2-b224-v1', reqId: 1, vector });

        expect([read?.length, read?.[767]]).toEqual([768, 0.5]);
    });

    it.each([
        ['another model', { model: 'other', vector }],
        ['a vector of another size', { model: 'siglip2-b224-v1', vector: 'AAAAPw==' }],
        ['no vector', { model: 'siglip2-b224-v1' }],
    ])('rejects %s', (_case, reply) => {
        expect(readQueryReply(reply)).toEqual({ error: 'Unexpected answer from the engine' });
    });

    it('passes on the engine\'s error', () => {
        expect(readQueryReply({ error: 'MODEL_MISSING' })).toEqual({ error: 'MODEL_MISSING' });
    });
});
