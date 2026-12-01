import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';
import { embeddingNormMigration } from '../../../../electron/data/migrations/010_embeddingNorm';
import { embeddingRepairMigration } from '../../../../electron/data/migrations/013_embeddingRepair';
import { MIGRATIONS } from '../../../../electron/data/migrations';

let testDb: Database.Database;
vi.mock('../../../../electron/db', () => ({ getDB: () => testDb }));
vi.mock('../../../../electron/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import { EmbeddingRepairRepository } from '../../../../electron/data/repositories/EmbeddingRepairRepository';

/** A description as the main model writes it (long), and one as the removed model did (length 1). */
const clear = [12, 16, ...new Array(510).fill(0)];
const old = [0.6, 0.8, ...new Array(510).fill(0)];
const blob = (values: number[]) => Buffer.from(new Float32Array(values).buffer);

interface FaceSeed { id: number; photo?: number; person?: number | null; ignored?: number; descriptor?: number[]; bucket?: number | null }

const addFace = ({ id, photo = 1, person = null, ignored = 0, descriptor = old, bucket = null }: FaceSeed) =>
    testDb.prepare(`INSERT INTO faces (id, photo_id, person_id, is_ignored, descriptor, embedding_norm, bucket_id, needs_bucketing,
                    suggested_person_id, match_distance, box_json) VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, 0.7, ?)`)
        .run(id, photo, person, ignored, blob(descriptor), Math.hypot(...descriptor), bucket,
            JSON.stringify({ x: 1, y: 2, width: 3, height: 4 }));
const face = (id: number) => testDb.prepare('SELECT * FROM faces WHERE id = ?').get(id) as Record<string, unknown>;

beforeEach(() => {
    testDb = new Database(':memory:');
    applyLegacyBaseline(testDb);
    embeddingNormMigration.up(testDb);
    embeddingRepairMigration.up(testDb);
    testDb.exec(`INSERT INTO photos (id, file_path, metadata_json) VALUES (1, 'a.jpg', '{"Orientation":"Rotate 90 CW"}'), (2, 'b.jpg', NULL);
                 INSERT INTO people (id, name) VALUES (5, 'A');`);
});
afterEach(() => testDb.close());

describe('embeddingRepairMigration', () => {
    it('is the next numbered migration and can run twice', () => {
        expect(embeddingRepairMigration.version).toBe(13);
        expect(MIGRATIONS[MIGRATIONS.length - 1]).toBe(embeddingRepairMigration);
        expect(() => embeddingRepairMigration.up(testDb)).not.toThrow();
    });
});

describe('EmbeddingRepairRepository', () => {
    it('counts only the faces described by the removed model', () => {
        addFace({ id: 1 });
        addFace({ id: 2, descriptor: clear });

        expect(EmbeddingRepairRepository.counts()).toEqual({ waiting: 1, skipped: 0 });
    });

    it('gives one photo with all its old faces, their boxes and its orientation', () => {
        addFace({ id: 1 });
        addFace({ id: 2 });
        addFace({ id: 3, descriptor: clear });

        expect(EmbeddingRepairRepository.nextPhoto()).toEqual({
            photoId: 1, filePath: 'a.jpg', orientation: 6,
            faces: [{ id: 1, box: { x: 1, y: 2, width: 3, height: 4 } }, { id: 2, box: { x: 1, y: 2, width: 3, height: 4 } }],
        });
    });

    it('takes photos with faces that are not ignored first', () => {
        addFace({ id: 1, photo: 1, ignored: 1 });
        addFace({ id: 2, photo: 2 });

        expect(EmbeddingRepairRepository.nextPhoto()?.photoId).toBe(2);
    });

    it('stores the new description with its strength and sends an unnamed face to be grouped again', () => {
        testDb.exec(`INSERT INTO face_buckets (id, bucket_type) VALUES (9, 'discovery')`);
        addFace({ id: 1, bucket: 9 });

        EmbeddingRepairRepository.save([{ faceId: 1, descriptor: clear }], []);

        expect(face(1)).toMatchObject({ embedding_norm: 20, bucket_id: null, needs_bucketing: 1, match_distance: null });
        expect(face(1).descriptor).toEqual(blob(clear));
        expect(testDb.prepare('SELECT COUNT(*) AS n FROM face_buckets').get()).toEqual({ n: 0 });
        expect(EmbeddingRepairRepository.counts().waiting).toBe(0);
    });

    it('keeps an ignored face out of grouping', () => {
        addFace({ id: 1, ignored: 1 });

        EmbeddingRepairRepository.save([{ faceId: 1, descriptor: clear }], []);

        expect(face(1)).toMatchObject({ is_ignored: 1, needs_bucketing: 0 });
    });

    it('keeps the name of a named face and remembers that its person needs a new average', () => {
        addFace({ id: 1, person: 5 });

        EmbeddingRepairRepository.save([{ faceId: 1, descriptor: clear }], []);

        expect(face(1)).toMatchObject({ person_id: 5, needs_bucketing: 0, match_distance: 0.7 });
        expect(EmbeddingRepairRepository.pendingPeople()).toEqual([5]);
        EmbeddingRepairRepository.clearPendingPerson(5);
        expect(EmbeddingRepairRepository.pendingPeople()).toEqual([]);
    });

    it('notes that the search index is out of date until it is told otherwise', () => {
        addFace({ id: 1 });
        expect(EmbeddingRepairRepository.isIndexStale()).toBe(false);

        EmbeddingRepairRepository.save([{ faceId: 1, descriptor: clear }], []);

        expect(EmbeddingRepairRepository.isIndexStale()).toBe(true);
        EmbeddingRepairRepository.clearIndexStale();
        expect(EmbeddingRepairRepository.isIndexStale()).toBe(false);
    });

    it('sets a face it could not read aside, changing nothing about it, until the list is cleared', () => {
        testDb.exec(`INSERT INTO face_buckets (id, bucket_type) VALUES (9, 'discovery')`);
        addFace({ id: 1, bucket: 9 });
        const before = face(1);

        EmbeddingRepairRepository.save([], [1]);

        expect(EmbeddingRepairRepository.counts()).toEqual({ waiting: 0, skipped: 1 });
        expect(EmbeddingRepairRepository.nextPhoto()).toBeNull();
        expect(face(1)).toEqual(before);
        EmbeddingRepairRepository.clearSkips();
        expect(EmbeddingRepairRepository.counts()).toEqual({ waiting: 1, skipped: 0 });
    });

    it("has the average of a person worked out again when one of their faces cannot be read", () => {
        addFace({ id: 1, person: 5 });

        EmbeddingRepairRepository.save([], [1]);

        expect(EmbeddingRepairRepository.pendingPeople()).toEqual([5]);
    });

    it('sets aside a face whose new description is not complete, so it is not asked for forever', () => {
        addFace({ id: 1 });

        EmbeddingRepairRepository.save([{ faceId: 1, descriptor: [1, 2] }], []);

        expect(EmbeddingRepairRepository.counts()).toEqual({ waiting: 0, skipped: 1 });
        expect(face(1).descriptor).toEqual(blob(old));
    });

    it('finds the faces that are left through their index, without reading every face', () => {
        const prepare = vi.spyOn(testDb, 'prepare');
        EmbeddingRepairRepository.counts();
        EmbeddingRepairRepository.nextPhoto();
        const queries = prepare.mock.calls.map(call => call[0]).filter(sql => sql.includes('embedding_norm'));
        prepare.mockRestore();

        expect(queries.length).toBeGreaterThan(0);
        for (const sql of queries) {
            const plan = testDb.prepare(`EXPLAIN QUERY PLAN ${sql}`).all() as { detail: string }[];
            expect(plan.map(row => row.detail).join(' | ')).toContain('idx_faces_old_embedding');
        }
    });

    describe('grouping the faces left on their own again', () => {
        const waiting = () => (testDb.prepare('SELECT id FROM faces WHERE needs_bucketing = 1 ORDER BY id').all() as { id: number }[]).map(r => r.id);
        const weak = [3, 4, ...new Array(510).fill(0)];
        const sharp = (id: number) => testDb.prepare('UPDATE faces SET blur_score = 80 WHERE id = ?').run(id);
        const blurry = () => testDb.prepare('UPDATE faces SET blur_score = 20').run();

        it('takes only repaired faces that are strong, unnamed, not ignored and in no group', () => {
            testDb.exec(`INSERT INTO face_buckets (id, bucket_type) VALUES (9, 'discovery')`);
            addFace({ id: 1, descriptor: clear });
            addFace({ id: 2, descriptor: clear, person: 5 });
            addFace({ id: 3, descriptor: clear, ignored: 1 });
            addFace({ id: 4, descriptor: clear, bucket: 9 });
            addFace({ id: 5, descriptor: weak });
            addFace({ id: 6, descriptor: old });
            addFace({ id: 7, descriptor: clear });
            blurry();
            sharp(7); // sharp faces were never described by the removed model

            EmbeddingRepairRepository.regroup();

            expect(waiting()).toEqual([1]);
        });

        it('is noted as done until a new repair is started', () => {
            expect(EmbeddingRepairRepository.isRegrouped()).toBe(false);

            EmbeddingRepairRepository.regroup();
            expect(EmbeddingRepairRepository.isRegrouped()).toBe(true);

            EmbeddingRepairRepository.clearRegrouped();
            expect(EmbeddingRepairRepository.isRegrouped()).toBe(false);
        });
    });

    it('does not overwrite a face that has been described again in the meantime', () => {
        addFace({ id: 1, descriptor: clear });
        const other = [0, 30, ...new Array(510).fill(0)];

        EmbeddingRepairRepository.save([{ faceId: 1, descriptor: other }], []);

        expect(face(1).descriptor).toEqual(blob(clear));
    });
});
