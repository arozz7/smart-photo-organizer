import { describe, it, expect, vi } from 'vitest';
import { EmbeddingBackfill, type EmbeddingBackfillDeps } from '../../../../electron/core/services/EmbeddingBackfill';

const photo = (id: number) => ({ id, filePath: `${id}.jpg`, previewPath: null });
const vector = Buffer.from([1, 2]);

function setup(over: Partial<EmbeddingBackfillDeps> = {}, photos = [photo(1), photo(2)]) {
    const clock = { now: 0 };
    const saved: number[] = [];
    const deps: EmbeddingBackfillDeps = {
        fetchBatch: vi.fn((skip, limit) => photos.filter(p => !skip.has(p.id) && !saved.includes(p.id)).slice(0, limit)),
        embed: vi.fn(async batch => ({ results: batch.map(p => ({ id: p.id, vector })) })),
        save: vi.fn(embeddings => { saved.push(...embeddings.map(e => e.photoId)); }),
        isBusy: () => false,
        shouldAbort: () => false,
        now: () => clock.now,
        ...over,
    };
    const backfill = new EmbeddingBackfill(deps, 16, 0);
    return { backfill, deps, saved, clock };
}

describe('EmbeddingBackfill', () => {
    it('embeds a batch and stores it, then has nothing left', async () => {
        const { backfill, saved } = setup();

        expect(await backfill.step()).toBe('indexed');
        expect(saved).toEqual([1, 2]);
        expect(await backfill.step()).toBe('done');
        expect(backfill.problem).toBeNull();
    });

    it('looks photos up once for several batches', async () => {
        const { backfill, deps, saved } = setup({}, Array.from({ length: 40 }, (_, i) => photo(i + 1)));

        for (let i = 0; i < 3; i++) await backfill.step();

        expect(saved).toHaveLength(40);
        expect(deps.fetchBatch).toHaveBeenCalledTimes(1);
    });

    it('waits while a scan or other AI work runs', async () => {
        const { backfill, deps } = setup({ isBusy: () => true });

        expect(await backfill.step()).toBe('busy');
        expect(deps.embed).not.toHaveBeenCalled();
    });

    it('stops when the app is shutting down', async () => {
        const { backfill, deps } = setup({ shouldAbort: () => true });

        expect(await backfill.step()).toBe('busy');
        expect(deps.embed).not.toHaveBeenCalled();
    });

    it('does not offer an unreadable photo again', async () => {
        const { backfill, deps, saved } = setup({
            embed: vi.fn(async batch => ({ results: batch.map(p => ({ id: p.id, vector: p.id === 1 ? null : vector })) })),
        });

        await backfill.step();

        expect(saved).toEqual([2]);
        expect(await backfill.step()).toBe('done');
        expect(deps.embed).toHaveBeenCalledTimes(1);
    });

    it('says the model has to be downloaded, keeps the photos for later and waits longer', async () => {
        const { backfill, saved } = setup({ embed: vi.fn(async () => ({ results: [], error: 'MODEL_MISSING' })) });

        expect(await backfill.step()).toBe('no-model');
        expect(await backfill.step()).toBe('no-model');
        expect(saved).toEqual([]);
        expect(backfill.problem).toBe('no-model');
        expect(backfill.delayMsAfter('no-model')).toBeGreaterThan(backfill.delayMsAfter('indexed'));
    });

    it('reads a missing model from a rejected request too, as the engine bridge rejects with the error text', async () => {
        const { backfill } = setup({ embed: vi.fn(async () => Promise.reject('MODEL_MISSING')) });

        expect(await backfill.step()).toBe('no-model');
    });

    it('keeps the photos for later when the engine fails or does not answer', async () => {
        const embed = vi.fn()
            .mockRejectedValueOnce(new Error('timeout'))
            .mockResolvedValueOnce({ results: [], error: 'boom' })
            .mockResolvedValue({ results: [{ id: 1, vector }, { id: 2, vector }] });
        const { backfill, saved } = setup({ embed });

        expect(await backfill.step()).toBe('failed');
        expect(await backfill.step()).toBe('failed');
        expect(backfill.problem).toBe('failed');
        expect(await backfill.step()).toBe('indexed');
        expect(saved).toEqual([1, 2]);
        expect(backfill.problem).toBeNull();
    });
});
