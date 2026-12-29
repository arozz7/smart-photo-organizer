import { describe, it, expect, beforeEach, vi } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';
import { fileIdentityMigration } from '../../../../electron/data/migrations/001_fileIdentity';
import { photoEmbeddingsMigration } from '../../../../electron/data/migrations/015_photoEmbeddings';

let testDb: Database.Database;
vi.mock('../../../../electron/db', () => ({ getDB: () => testDb }));

import { PhotoEmbeddingRepository } from '../../../../electron/data/repositories/PhotoEmbeddingRepository';

const vector = Buffer.from([1, 2, 3, 4]);
const ids = (skip = new Set<number>()) => PhotoEmbeddingRepository.getPhotosNeedingEmbedding('m2', skip, 10).map(p => p.id);

describe('PhotoEmbeddingRepository', () => {
    beforeEach(() => {
        testDb = new Database(':memory:');
        applyLegacyBaseline(testDb);
        fileIdentityMigration.up(testDb);
        photoEmbeddingsMigration.up(testDb);
        const photo = testDb.prepare('INSERT INTO photos (id, file_path, preview_cache_path, missing_since) VALUES (?, ?, ?, ?)');
        const scanned = testDb.prepare(`INSERT INTO scan_history (photo_id, status) VALUES (?, 'success')`);
        photo.run(1, 'a.jpg', 'p/a.jpg', null);
        photo.run(2, 'b.jpg', null, null);
        photo.run(3, 'gone.jpg', null, '2026-12-01T00:00:00Z');
        photo.run(4, 'unscanned.jpg', null, null);
        [1, 2, 3].forEach(id => scanned.run(id));
    });

    it('offers scanned photos that are still on disk and have no embedding, newest first', () => {
        expect(PhotoEmbeddingRepository.getPhotosNeedingEmbedding('m2', new Set(), 10)).toEqual([
            { id: 2, filePath: 'b.jpg', previewPath: null },
            { id: 1, filePath: 'a.jpg', previewPath: 'p/a.jpg' },
        ]);
    });

    it('leaves out the photos to skip', () => {
        expect(ids(new Set([2]))).toEqual([1]);
    });

    it('offers a photo again when another model made its embedding, and replaces that one', () => {
        PhotoEmbeddingRepository.save('m1', [{ photoId: 1, vector }]);
        expect(ids()).toEqual([2, 1]);

        PhotoEmbeddingRepository.save('m2', [{ photoId: 1, vector }]);

        expect(ids()).toEqual([2]);
        expect(testDb.prepare('SELECT photo_id, model FROM photo_embeddings').all()).toEqual([{ photo_id: 1, model: 'm2' }]);
    });

    it('does not keep an embedding for a photo deleted while it was being made', () => {
        PhotoEmbeddingRepository.save('m2', [{ photoId: 99, vector }]);

        expect(testDb.prepare('SELECT COUNT(*) AS n FROM photo_embeddings').get()).toEqual({ n: 0 });
    });

    it('reads back the vectors of one model', () => {
        PhotoEmbeddingRepository.save('m2', [{ photoId: 2, vector }]);
        PhotoEmbeddingRepository.save('m1', [{ photoId: 1, vector }]);

        expect([...PhotoEmbeddingRepository.vectors('m2')]).toEqual([{ photoId: 2, vector }]);
    });

    it('counts what is left', () => {
        PhotoEmbeddingRepository.save('m2', [{ photoId: 2, vector }]);

        expect(PhotoEmbeddingRepository.countPhotosNeedingEmbedding('m2')).toBe(1);
    });
});
