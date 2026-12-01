/** Which photos were imported but never scanned, against a real in-memory library. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';
import { fileIdentityMigration } from '../../../../electron/data/migrations/001_fileIdentity';
import { unscannedIndexesMigration } from '../../../../electron/data/migrations/012_unscannedIndexes';

let testDb: Database.Database;
vi.mock('electron', () => ({ app: { getPath: vi.fn(() => 'C:\\tmp') } }));
vi.mock('../../../../electron/db', () => ({ getDB: () => testDb }));
vi.mock('../../../../electron/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import { UnscannedPhotoRepository } from '../../../../electron/data/repositories/UnscannedPhotoRepository';

function photo(id: number, values: { blur?: number; missing?: string } = {}) {
    testDb.prepare('INSERT INTO photos (id, file_path, blur_score, missing_since, metadata_json) VALUES (?, ?, ?, ?, ?)')
        .run(id, `p${id}.jpg`, values.blur ?? null, values.missing ?? null, '{"big":"data"}');
}
const history = (photoId: number, status: 'success' | 'error') =>
    testDb.prepare('INSERT INTO scan_history (photo_id, status) VALUES (?, ?)').run(photoId, status);

describe('UnscannedPhotoRepository', () => {
    beforeEach(() => {
        testDb = new Database(':memory:');
        applyLegacyBaseline(testDb);
        fileIdentityMigration.up(testDb);
        unscannedIndexesMigration.up(testDb);
        photo(1); // never scanned
        photo(2); history(2, 'success');
        photo(3); history(3, 'error'); // tried and failed
        photo(4); testDb.prepare(`INSERT INTO faces (photo_id, box_json) VALUES (4, '{}')`).run();
        photo(5, { blur: 80 });
        photo(6, { missing: '2026-01-01' });
        photo(7); // never scanned
    });
    afterEach(() => testDb.close());

    it('counts as waiting only photos with no scan record, no faces, no blur score and not marked missing', () => {
        expect(UnscannedPhotoRepository.neverScanned()).toEqual({ waiting: 2, missing: 1 });
    });

    it('says there is nothing waiting in a library where everything was scanned', () => {
        testDb.exec('UPDATE photos SET blur_score = 1');

        expect(UnscannedPhotoRepository.neverScanned()).toEqual({ waiting: 0, missing: 0 });
    });

    it('counts every photo in the library', () => {
        expect(UnscannedPhotoRepository.total()).toBe(7);
    });

    it('gives them in order after an id, with nothing but what the queue needs', () => {
        expect(UnscannedPhotoRepository.page(0, 10)).toEqual([{ id: 1, file_path: 'p1.jpg' }, { id: 7, file_path: 'p7.jpg' }]);
        expect(UnscannedPhotoRepository.page(1, 10).map(p => p.id)).toEqual([7]);
        expect(UnscannedPhotoRepository.page(0, 1).map(p => p.id)).toEqual([1]);
    });

    it('counts the photos that were tried and never succeeded', () => {
        history(2, 'error'); // succeeded once: not a failure
        history(3, 'error');

        expect(UnscannedPhotoRepository.countFailed()).toBe(1);
    });

    it('says which of a list of photos were never scanned, however long the list', () => {
        const many = [1, 2, 3, 4, 5, 6, 7, ...Array.from({ length: 1500 }, (_, i) => 100 + i)];

        // 6 is marked missing, but this is asked about files a folder scan has just found
        expect(UnscannedPhotoRepository.among(many)).toEqual([1, 6, 7]);
        expect(UnscannedPhotoRepository.among([])).toEqual([]);
    });

    it('reads through the indexes, not through every photo and scan record', () => {
        const prepared = vi.spyOn(testDb, 'prepare');
        UnscannedPhotoRepository.neverScanned();
        UnscannedPhotoRepository.page(0, 10);
        UnscannedPhotoRepository.countFailed();
        const queries = prepared.mock.calls.map(([sql]) => sql);
        prepared.mockRestore();

        expect(queries).toHaveLength(3);
        for (const sql of queries) {
            const params = Array((sql.match(/\?/g) ?? []).length).fill(1);
            const plan = (testDb.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params) as { detail: string }[]).map(s => s.detail);
            expect(plan.find(step => /^(SCAN|SEARCH) p /.test(step))).toContain('idx_photos_without_blur_score');
            expect(plan.filter(step => /^SCAN (h|scan_history)\b/.test(step))).toEqual([]);
        }
    });
});
