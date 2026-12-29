import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';
import { fileIdentityMigration } from '../../../../electron/data/migrations/001_fileIdentity';
import { photoEmbeddingsMigration } from '../../../../electron/data/migrations/015_photoEmbeddings';
import { MIGRATIONS } from '../../../../electron/data/migrations';

describe('photoEmbeddingsMigration', () => {
    let db: Database.Database;
    const stored = () => (db.prepare('SELECT COUNT(*) AS n FROM photo_embeddings').get() as { n: number }).n;
    const embed = () => db.prepare(`INSERT INTO photo_embeddings (photo_id, model, vector) VALUES (1, 'm', x'0000')`).run();

    beforeEach(() => {
        db = new Database(':memory:');
        applyLegacyBaseline(db);
        fileIdentityMigration.up(db);
        photoEmbeddingsMigration.up(db);
        db.prepare(`INSERT INTO photos (id, file_path, file_size, file_mtime) VALUES (1, 'a.jpg', 10, 100)`).run();
        embed();
    });
    afterEach(() => db.close());

    it('is registered as migration 15', () => {
        expect(photoEmbeddingsMigration.version).toBe(15);
        expect(MIGRATIONS[14]).toBe(photoEmbeddingsMigration);
    });

    it('can run twice', () => {
        expect(() => photoEmbeddingsMigration.up(db)).not.toThrow();
    });

    it('drops the embedding with its photo', () => {
        db.prepare('DELETE FROM photos WHERE id = 1').run();

        expect(stored()).toBe(0);
    });

    it.each([['file_size = 11'], ['file_mtime = 101']])('drops the embedding when the file changes (%s)', change => {
        db.exec(`UPDATE photos SET ${change} WHERE id = 1`);

        expect(stored()).toBe(0);
    });

    it('keeps it when the file only moved, or its details are written again unchanged', () => {
        db.exec(`UPDATE photos SET file_path = 'b.jpg', file_size = 10, file_mtime = 100 WHERE id = 1`);

        expect(stored()).toBe(1);
    });

    it('keeps it when file details are recorded for the first time', () => {
        db.exec(`UPDATE photos SET file_size = NULL, file_mtime = NULL WHERE id = 1`);
        db.exec('DELETE FROM photo_embeddings');
        embed();

        db.exec(`UPDATE photos SET file_size = 10, file_mtime = 100 WHERE id = 1`);

        expect(stored()).toBe(1);
    });
});
