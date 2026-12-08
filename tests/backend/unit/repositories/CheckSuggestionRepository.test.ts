import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';
import { faceFlagsMigration } from '../../../../electron/data/migrations/003_faceFlags';
import { removedFacesMigration } from '../../../../electron/data/migrations/014_removedFaces';

let testDb: Database.Database;
vi.mock('../../../../electron/db', () => ({ getDB: () => testDb }));

import { CheckSuggestionRepository } from '../../../../electron/data/repositories/CheckSuggestionRepository';
import { FlagRepository } from '../../../../electron/data/repositories/FlagRepository';
import { FaceRepository } from '../../../../electron/data/repositories/FaceRepository';

const AT = '2026-11-29T10:00:00Z';

function seed(id: number, { entity = 'human', score = 0.9, yaw = 0, person = null as number | null, ignored = 0 } = {}) {
    if (person) testDb.prepare(`INSERT OR IGNORE INTO people (id, name) VALUES (?, 'Person ' || ?)`).run(person, person);
    testDb.prepare(
        `INSERT INTO faces (id, photo_id, box_json, score, pose_yaw, person_id, is_ignored, entity_type, descriptor, verification_attempts)
         VALUES (?, 1, '{"x":1,"y":2,"width":3,"height":4}', ?, ?, ?, ?, ?, x'00', 0)`,
    ).run(id, score, yaw, person, ignored, entity);
}

const suggested = () => CheckSuggestionRepository.list(0, 50).map(tile => tile.faceId);
const face = (id: number) => testDb.prepare('SELECT is_ignored, ignore_source, entity_type, verification_attempts FROM faces WHERE id = ?').get(id);

describe('CheckSuggestionRepository (faces the background check answered "no" for)', () => {
    beforeEach(() => {
        testDb = new Database(':memory:');
        applyLegacyBaseline(testDb);
        faceFlagsMigration.up(testDb);
        removedFacesMigration.up(testDb);
        testDb.prepare(`INSERT INTO photos (id, file_path, preview_cache_path, width, height) VALUES (1, 'a.jpg', 'p.jpg', 400, 300)`).run();
    });
    afterEach(() => testDb.close());

    it('lists only suggested faces that are still unassigned and not ignored, whatever their score or kind', () => {
        seed(1, { score: 0.95 });
        seed(2, { entity: 'suspect', score: 0.41 });
        seed(3, { person: 7 });
        seed(4, { ignored: 1 });
        seed(5); // never suggested
        [1, 2, 3, 4].forEach(id => CheckSuggestionRepository.record(id, AT));

        expect(suggested()).toEqual([2, 1]); // lowest detector score first
    });

    it('counts the suggestions and how many of them are turned heads', () => {
        seed(1, { yaw: 60 });
        seed(2, { yaw: 0 });
        [1, 2].forEach(id => CheckSuggestionRepository.record(id, AT));

        expect(CheckSuggestionRepository.count()).toEqual({ total: 2, turned: 1 });
    });

    it('records a suggestion once', () => {
        seed(1);

        CheckSuggestionRepository.record(1, AT);
        CheckSuggestionRepository.record(1, AT);

        expect(CheckSuggestionRepository.count().total).toBe(1);
    });

    it('ignores what the user chose as the user\'s own ignore, and can undo it', () => {
        seed(1);
        CheckSuggestionRepository.record(1, AT);

        expect(CheckSuggestionRepository.ignore([1], AT)).toEqual([1]);
        expect(face(1)).toMatchObject({ is_ignored: 1, ignore_source: 'user' });
        expect(suggested()).toEqual([]);

        expect(FlagRepository.restoreNonFace([1])).toEqual([1]);
        expect(suggested()).toEqual([1]);
    });

    it('keeps an uncertain face as a face: it joins review, is not offered again and is not asked about again', () => {
        seed(2, { entity: 'suspect' });
        CheckSuggestionRepository.record(2, AT);

        expect(CheckSuggestionRepository.keep([2], AT)).toBe(1);

        expect(face(2)).toEqual({ is_ignored: 0, ignore_source: null, entity_type: 'human', verification_attempts: 1 });
        expect(suggested()).toEqual([]);
    });

    it('is not marked as uncertain again by the low-score check once it was answered, or kept by the user', () => {
        seed(1, { score: 0.4 }); // answered "no"
        seed(2, { score: 0.4, entity: 'suspect' }); // answered, then kept
        seed(3, { score: 0.4 }); // kept from the detector list
        seed(4, { score: 0.4 }); // never asked
        CheckSuggestionRepository.record(1, AT);
        CheckSuggestionRepository.record(2, AT);
        CheckSuggestionRepository.keep([2], AT);
        FlagRepository.dismissNonFace([3], 0.55, AT);

        expect(FaceRepository.markLowConfidenceAsSuspect()).toBe(1);

        expect([1, 2, 3, 4].map(id => (face(id) as { entity_type: string }).entity_type)).toEqual(['human', 'human', 'human', 'suspect']);
    });

    it('reads from the saved answers outward, never through every face (that froze the window on a large library)', () => {
        seed(1);
        CheckSuggestionRepository.record(1, AT);
        const prepared = vi.spyOn(testDb, 'prepare');

        CheckSuggestionRepository.count();
        CheckSuggestionRepository.list(0, 50);
        CheckSuggestionRepository.keep([1], AT);

        const reads = prepared.mock.calls.map(([sql]) => sql).filter(sql => sql.includes('check_non_face') && /^\s*SELECT/.test(sql));
        prepared.mockRestore();
        expect(reads).toHaveLength(3);
        for (const sql of reads) {
            const params = Array((sql.match(/\?/g) ?? []).length).fill(1);
            const plan = (testDb.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params) as { detail: string }[]).map(step => step.detail);
            expect(plan.find(step => /^(SCAN|SEARCH) f /.test(step))).toContain('INTEGER PRIMARY KEY');
        }
    });

    it('changes nothing for a face that is no longer a suggestion (an out-of-date page)', () => {
        seed(3, { person: 7 });
        CheckSuggestionRepository.record(3, AT);

        expect(CheckSuggestionRepository.ignore([3], AT)).toEqual([]);
        expect(CheckSuggestionRepository.keep([3], AT)).toBe(0);
        expect(face(3)).toMatchObject({ is_ignored: 0 });
    });
});
