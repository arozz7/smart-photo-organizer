import { describe, it, expect, beforeEach, vi } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';
import { removedFacesMigration } from '../../../../electron/data/migrations/014_removedFaces';

let testDb: Database.Database;
vi.mock('../../../../electron/db', () => ({ getDB: () => testDb }));

import { FaceRepository } from '../../../../electron/data/repositories/FaceRepository';

const row = (id: number) => testDb.prepare('SELECT person_id, is_ignored, ignore_source, removed_at FROM faces WHERE id = ?').get(id) as { person_id: number | null; is_ignored: number; ignore_source: string | null; removed_at: string | null };

describe('FaceRepository.ignoreUnnamedFaces', () => {
    beforeEach(() => {
        testDb = new Database(':memory:');
        applyLegacyBaseline(testDb);
        removedFacesMigration.up(testDb);
        testDb.prepare(`INSERT INTO photos (id, file_path, width, height) VALUES (1, 'a.jpg', 100, 100)`).run();
        testDb.prepare(`INSERT INTO people (id, name) VALUES (1, 'Nadia')`).run();
        const insert = testDb.prepare(`INSERT INTO faces (id, photo_id, box_json, person_id, is_ignored, removed_at) VALUES (?, 1, '{"x":0,"y":0,"width":9,"height":9}', ?, ?, ?)`);
        insert.run(1, null, 0, null); // unnamed
        insert.run(2, 1, 0, null);    // named since the list was made
        insert.run(3, null, 1, null); // already ignored by the user
        insert.run(4, null, 0, '2026-12-06T10:00:00Z'); // removed
    });

    it('ignores only faces that still have no person and are neither ignored nor removed, and records who did it', () => {
        const changed = FaceRepository.ignoreUnnamedFaces([1, 2, 3, 4], 'background_verification');

        expect(changed).toBe(1);
        expect(row(1)).toMatchObject({ is_ignored: 1, ignore_source: 'background_verification' });
        expect(row(2)).toMatchObject({ person_id: 1, is_ignored: 0, ignore_source: null });
        expect(row(3).ignore_source).toBeNull(); // left as the user's
        expect(row(4).is_ignored).toBe(0);
    });

    it('does nothing for an empty list', () => {
        expect(FaceRepository.ignoreUnnamedFaces([], 'background_verification')).toBe(0);
    });
});
