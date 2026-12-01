import { describe, it, expect } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';
import { unscannedIndexesMigration } from '../../../../electron/data/migrations/012_unscannedIndexes';
import { MIGRATIONS } from '../../../../electron/data/migrations';

describe('unscannedIndexesMigration', () => {
    it('is registered as migration 12', () => {
        expect(unscannedIndexesMigration.version).toBe(12);
        expect(MIGRATIONS[11]).toBe(unscannedIndexesMigration);
    });

    it('adds the two indexes, changes no data and is safe to run twice', () => {
        const db = new Database(':memory:');
        applyLegacyBaseline(db);
        db.exec(`INSERT INTO photos (id, file_path) VALUES (1, 'a.jpg');
                 INSERT INTO scan_history (photo_id, status) VALUES (1, 'success');`);

        unscannedIndexesMigration.up(db);
        expect(() => unscannedIndexesMigration.up(db)).not.toThrow();

        const indexes = (db.prepare(`SELECT name FROM sqlite_master WHERE type = 'index'`).all() as { name: string }[]).map(r => r.name);
        expect(indexes).toEqual(expect.arrayContaining(['idx_scan_history_photo', 'idx_photos_without_blur_score']));
        expect(db.prepare('SELECT COUNT(*) AS n FROM scan_history').get()).toEqual({ n: 1 });
        db.close();
    });
});
