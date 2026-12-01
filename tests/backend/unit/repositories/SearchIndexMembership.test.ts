import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';
import { embeddingNormMigration } from '../../../../electron/data/migrations/010_embeddingNorm';

let testDb: Database.Database;
vi.mock('../../../../electron/db', () => ({ getDB: () => testDb }));

import { FaceRepository } from '../../../../electron/data/repositories/FaceRepository';
import { NamedFaceFingerprintRepository } from '../../../../electron/data/repositories/NamedFaceFingerprintRepository';
import { embeddingNorm } from '../../../../electron/data/repositories/searchIndexFaces';

describe('which faces the search index holds', () => {
    beforeEach(() => {
        testDb = new Database(':memory:');
        applyLegacyBaseline(testDb);
        embeddingNormMigration.up(testDb);
        testDb.prepare(`INSERT INTO photos (id, file_path) VALUES (1, 'a.jpg')`).run();
        testDb.prepare(`INSERT INTO people (id, name) VALUES (1, 'A')`).run();
    });
    afterEach(() => testDb.close());

    const insert = (id: number, norm: number | null, source = 'ai_scan', confirmed = 1) =>
        testDb.prepare('INSERT INTO faces (id, photo_id, person_id, descriptor, embedding_norm, assignment_source, is_confirmed, is_ignored) VALUES (?, 1, 1, ?, ?, ?, ?, 0)')
            .run(id, Buffer.alloc(8), norm, source, confirmed);

    it('leaves out faces with a very weak embedding, which otherwise attract every other weak detection', () => {
        insert(1, 21);    // a clear face
        insert(2, 9);     // weak: too little face
        insert(3, 13.99); // weak
        insert(4, 14);    // the first strength that counts
        insert(5, 1);     // from the removed second model: cannot be compared with the others
        insert(6, null);  // not measured: stays

        const ids = FaceRepository.getNamedFaceDescriptors().map(f => f.id).sort();

        expect(ids).toEqual([1, 4, 6]);
    });

    it('gives the sync the same set as the index, so it does not rebuild for ever', () => {
        insert(1, 21);
        insert(2, 9);
        insert(3, 20, 'auto_rematch', 0); // an unconfirmed re-match stays out as before

        expect(NamedFaceFingerprintRepository.get()).toEqual({ count: 1, idSum: 1, idSquareSum: 1 });
        expect(FaceRepository.getNamedFaceDescriptors().map(f => f.id)).toEqual([1]);
    });

    it('measures the strength of a descriptor as stored', () => {
        expect(embeddingNorm(Buffer.from(new Float32Array([3, 4]).buffer))).toBe(5);
        expect(embeddingNorm(null)).toBeNull();
    });
});
