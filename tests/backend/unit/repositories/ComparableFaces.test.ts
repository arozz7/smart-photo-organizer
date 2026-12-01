import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';
import { embeddingNormMigration } from '../../../../electron/data/migrations/010_embeddingNorm';

let testDb: Database.Database;
vi.mock('../../../../electron/db', () => ({ getDB: () => testDb }));
vi.mock('../../../../electron/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import { FaceRepository } from '../../../../electron/data/repositories/FaceRepository';

const blob = Buffer.from(new Float32Array(512).buffer);

describe("the faces a person's averages are made from", () => {
    beforeEach(() => {
        testDb = new Database(':memory:');
        applyLegacyBaseline(testDb);
        embeddingNormMigration.up(testDb);
        testDb.exec(`INSERT INTO photos (id, file_path) VALUES (1, 'a.jpg'); INSERT INTO people (id, name) VALUES (5, 'A');`);
        const add = testDb.prepare('INSERT INTO faces (id, photo_id, person_id, is_confirmed, descriptor, embedding_norm) VALUES (?, 1, 5, 1, ?, ?)');
        add.run(1, blob, 20);   // main model
        add.run(2, blob, 1);    // removed second model
        add.run(3, blob, null); // strength not recorded
    });
    afterEach(() => testDb.close());

    it('leaves out descriptions of the removed model among confirmed faces', () => {
        expect(FaceRepository.getConfirmedFaces(5).map(face => face.id).sort()).toEqual([1, 3]);
    });

    it('leaves them out among the dated faces too', () => {
        expect(FaceRepository.getAssignedFacesWithDates(5).map(face => face.id).sort()).toEqual([1, 3]);
    });
});
