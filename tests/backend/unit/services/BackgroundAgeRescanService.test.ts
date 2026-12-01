/** An age estimate cut off by the engine must leave the face, and the backfill itself, to be finished later. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';

let testDb: Database.Database;
vi.mock('electron', () => ({ app: { getPath: vi.fn(() => 'C:\\tmp') }, BrowserWindow: { getAllWindows: () => [] } }));
vi.mock('../../../../electron/db', () => ({ getDB: () => testDb }));
vi.mock('../../../../electron/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import { BackgroundAgeRescanService } from '../../../../electron/core/services/BackgroundAgeRescanService';
import { RequestNotAnswered } from '../../../../electron/core/interfaces/RequestNotAnswered';

describe('age backfill and an engine that does not answer', () => {
    beforeEach(() => {
        testDb = new Database(':memory:');
        applyLegacyBaseline(testDb);
        testDb.prepare(`INSERT INTO people (id, name) VALUES (1, 'Person 1')`).run();
        testDb.prepare(`INSERT INTO photos (id, file_path) VALUES (1, 'a.jpg')`).run();
        testDb.prepare(`INSERT INTO faces (id, photo_id, person_id, box_json, descriptor, is_ignored) VALUES (10, 1, 1, '{}', ?, 0)`).run(Buffer.alloc(16));
    });
    afterEach(() => { testDb.close(); });

    const noEstimate = (failureReason: string) => ({ extractAgeFromFace: vi.fn().mockResolvedValue({ age: null, failureReason }) });
    const batch = (service: BackgroundAgeRescanService) => (service as unknown as { processNextBatch(): Promise<number | null> }).processNextBatch();
    const estimate = () => testDb.prepare('SELECT estimated_age, age_failure_reason FROM faces WHERE id = 10').get();
    const notEstimated = { estimated_age: null, age_failure_reason: null };

    it('writes nothing while the engine cannot work', async () => {
        const service = new BackgroundAgeRescanService(noEstimate('exception:CUDA out of memory. Tried to allocate') as never, () => true);

        expect(await batch(service)).toBeNull();

        expect(estimate()).toEqual(notEstimated);
    });

    it('leaves a face whose photo cannot be reached for another run, without asking again in this one', async () => {
        const engine = noEstimate('image_load_failed');
        const service = new BackgroundAgeRescanService(engine as never, () => false);

        await batch(service);
        await batch(service);

        expect(estimate()).toEqual(notEstimated);
        expect(engine.extractAgeFromFace).toHaveBeenCalledTimes(1);
    });

    it('records that no age could be estimated when the photo is there', async () => {
        const service = new BackgroundAgeRescanService(noEstimate('crop_too_small') as never, () => true);

        await batch(service);

        expect(estimate()).toEqual({ estimated_age: -1, age_failure_reason: 'crop_too_small' });
    });

    it('writes nothing, and does not take the cut-off batch for the end of the work', async () => {
        const service = new BackgroundAgeRescanService({ extractAgeFromFace: vi.fn().mockRejectedValue(new RequestNotAnswered('shutdown')) } as never);

        const processed = await (service as unknown as { processNextBatch(): Promise<number | null> }).processNextBatch();

        expect(processed).toBeNull();
        expect(testDb.prepare('SELECT estimated_age, age_failure_reason FROM faces WHERE id = 10').get())
            .toEqual({ estimated_age: null, age_failure_reason: null });
    });
});
