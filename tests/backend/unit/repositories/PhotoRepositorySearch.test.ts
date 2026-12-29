import { describe, it, expect, beforeEach, vi } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';

let testDb: Database.Database;
vi.mock('../../../../electron/db', () => ({ getDB: () => testDb }));

import { PhotoRepository } from '../../../../electron/data/repositories/PhotoRepository';

describe('PhotoRepository for search', () => {
    beforeEach(() => {
        testDb = new Database(':memory:');
        applyLegacyBaseline(testDb);
        const photo = testDb.prepare('INSERT INTO photos (id, file_path) VALUES (?, ?)');
        [1, 2, 3].forEach(id => photo.run(id, `${id}.jpg`));
        testDb.prepare(`INSERT INTO people (id, name) VALUES (10, 'A'), (11, 'B')`).run();
        const face = testDb.prepare('INSERT INTO faces (photo_id, person_id) VALUES (?, ?)');
        [[1, 10], [1, 11], [2, 10], [3, 11]].forEach(([p, person]) => face.run(p, person));
    });

    it('finds only the photos that show every chosen person', () => {
        expect(PhotoRepository.getPhotoIds({ people: [10, 11] })).toEqual([1]);
        expect(PhotoRepository.getPhotos(1, 10, 'date_desc', { people: [10, 11] }).total).toBe(1);
        expect(PhotoRepository.getPhotoIds({ people: [10] }).sort()).toEqual([1, 2]);
    });

    it('gives rows in the order asked for, leaving out ids that are gone', () => {
        expect(PhotoRepository.getPhotosByIds([3, 99, 1]).map(p => p.id)).toEqual([3, 1]);
    });
});
