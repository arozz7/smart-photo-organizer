import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';
import { removedFacesMigration } from '../../../../electron/data/migrations/014_removedFaces';
import { MIGRATIONS } from '../../../../electron/data/migrations';

describe('removedFacesMigration', () => {
    let db: Database.Database;
    beforeEach(() => {
        db = new Database(':memory:');
        applyLegacyBaseline(db);
        db.prepare(`INSERT INTO photos (id, file_path) VALUES (1, 'a.jpg')`).run();
        db.prepare(`INSERT INTO faces (id, photo_id, is_ignored, ignore_source) VALUES (1, 1, 1, 'user')`).run();
    });
    afterEach(() => db.close());

    it('is registered as migration 14', () => {
        expect(removedFacesMigration.version).toBe(14);
        expect(MIGRATIONS[13]).toBe(removedFacesMigration);
    });

    it('adds an empty removed_at to every stored face and keeps their data', () => {
        removedFacesMigration.up(db);

        expect(db.prepare('SELECT removed_at, is_ignored, ignore_source FROM faces WHERE id = 1').get()).toEqual({ removed_at: null, is_ignored: 1, ignore_source: 'user' });
    });

    it('can run twice', () => {
        removedFacesMigration.up(db);

        expect(() => removedFacesMigration.up(db)).not.toThrow();
    });
});
