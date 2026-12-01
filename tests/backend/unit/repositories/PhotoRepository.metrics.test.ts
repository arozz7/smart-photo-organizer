/** The scan statistics the Queues page reads, against a real in-memory library. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';

let testDb: Database.Database;
vi.mock('electron', () => ({ app: { getPath: vi.fn(() => 'C:\\tmp') } }));
vi.mock('../../../../electron/db', () => ({ getDB: () => testDb }));
vi.mock('../../../../electron/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import { PhotoRepository } from '../../../../electron/data/repositories/PhotoRepository';

describe('PhotoRepository.getMetricsHistory', () => {
    beforeEach(() => {
        testDb = new Database(':memory:');
        applyLegacyBaseline(testDb);
        const add = testDb.prepare(`INSERT INTO scan_history (photo_id, status, scan_ms, tag_ms, face_count, timestamp) VALUES (?, ?, ?, ?, ?, ?)`);
        add.run(1, 'success', 100, 50, 2, Date.now() - 7_200_000);
        add.run(2, 'error', null, null, null, Date.now() - 1000);
        add.run(3, 'success', 300, 0, 1, Date.now());
    });
    afterEach(() => testDb.close());

    it('gives the newest records first, with totals of the successful ones and the last hour', () => {
        const { history, stats } = PhotoRepository.getMetricsHistory(2);

        expect((history as { photo_id: number }[]).map(r => r.photo_id)).toEqual([3, 2]);
        expect(stats).toEqual({ total_scans: 2, face_scans: 2, total_processing_time: 450, total_faces: 3, last_hour_scans: 2 });
    });

    it('finds the newest records without sorting the whole scan record', () => {
        const prepared = vi.spyOn(testDb, 'prepare');
        PhotoRepository.getMetricsHistory(50);
        const newest = prepared.mock.calls.map(([sql]) => sql).find(sql => sql.includes('LIMIT'))!;
        prepared.mockRestore();

        const plan = (testDb.prepare(`EXPLAIN QUERY PLAN ${newest}`).all(50) as { detail: string }[]).map(s => s.detail);

        expect(plan.filter(step => step.includes('TEMP B-TREE'))).toEqual([]);
    });
});
