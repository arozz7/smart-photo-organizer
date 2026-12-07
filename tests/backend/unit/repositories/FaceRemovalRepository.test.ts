import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';
import { rematchLogMigration } from '../../../../electron/data/migrations/002_rematchLog';
import { faceFlagsMigration } from '../../../../electron/data/migrations/003_faceFlags';
import { profileSuggestionLogMigration } from '../../../../electron/data/migrations/004_profileSuggestionLog';
import { pictureLogMigration } from '../../../../electron/data/migrations/005_pictureLog';
import { weakScanAssignmentsMigration } from '../../../../electron/data/migrations/007_weakScanAssignments';
import { doubtfulLogMigration } from '../../../../electron/data/migrations/008_doubtfulLog';
import { embeddingNormMigration } from '../../../../electron/data/migrations/010_embeddingNorm';
import { weakSuggestionsMigration } from '../../../../electron/data/migrations/011_weakSuggestions';
import { embeddingRepairMigration } from '../../../../electron/data/migrations/013_embeddingRepair';
import { removedFacesMigration } from '../../../../electron/data/migrations/014_removedFaces';

let testDb: Database.Database;
vi.mock('../../../../electron/db', () => ({ getDB: () => testDb }));

import { FaceRemovalRepository } from '../../../../electron/data/repositories/FaceRemovalRepository';
import { FaceRepository } from '../../../../electron/data/repositories/FaceRepository';

const BOX = JSON.stringify({ x: 10, y: 20, width: 30, height: 40 });
const AT = '2026-12-06T10:00:00Z';
const NOW = '2026-12-07T08:30:00Z';

interface FaceSeed { id: number; person?: number | null; ignored?: number; source?: string | null; reference?: number; bucket?: number | null; removed?: boolean }

function seed(faces: FaceSeed[]) {
    testDb.prepare(`INSERT OR IGNORE INTO photos (id, file_path, preview_cache_path, width, height) VALUES (1, 'a.jpg', 'a_preview.jpg', 4000, 3000)`).run();
    const insert = testDb.prepare(`INSERT INTO faces (id, photo_id, box_json, descriptor, descriptor_v2, person_id, is_ignored, ignore_source, is_reference, bucket_id, removed_at,
                                                      score, pose_yaw, pose_pitch, pose_roll, face_quality, embedding_norm, suggested_person_id, match_distance, needs_bucketing, entity_type)
                                   VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0.9, 12, 3, 1, 0.8, 1.0, 5, 0.4, 1, 'human')`);
    for (const f of faces) {
        if (f.person) testDb.prepare('INSERT OR IGNORE INTO people (id, name) VALUES (?, ?)').run(f.person, `Person ${f.person}`);
        if (f.bucket) testDb.prepare('INSERT OR IGNORE INTO face_buckets (id, face_count) VALUES (?, 99)').run(f.bucket);
        insert.run(f.id, BOX, Buffer.alloc(8), Buffer.alloc(8), f.person ?? null, f.ignored ?? 0, f.source ?? null, f.reference ?? 0, f.bucket ?? null, f.removed ? AT : null);
    }
}

const face = (id: number) => testDb.prepare('SELECT * FROM faces WHERE id = ?').get(id) as Record<string, unknown>;
const count = (table: string, faceId: number) => (testDb.prepare(`SELECT COUNT(*) AS c FROM ${table} WHERE face_id = ?`).get(faceId) as { c: number }).c;

function seedLogs(faceId: number) {
    testDb.prepare(`INSERT INTO face_flags (face_id, kind, score, model, status, created_at) VALUES (?, 'non_face', 1, 'm', 'suggested', ?)`).run(faceId, AT);
    testDb.prepare(`INSERT INTO rematch_log (face_id, person_id, distance, assigned_at) VALUES (?, 1, 0.3, ?)`).run(faceId, AT);
    testDb.prepare(`INSERT INTO profile_suggestion_log (face_id, person_id, status, distance, created_at) VALUES (?, 1, 'assigned', 0.3, ?)`).run(faceId, AT);
    testDb.prepare(`INSERT INTO picture_log (face_id, action, created_at) VALUES (?, 'ignored', ?)`).run(faceId, AT);
    testDb.prepare(`INSERT INTO assignment_repair_log (face_id, repair, created_at) VALUES (?, 'x', ?)`).run(faceId, AT);
    testDb.prepare(`INSERT INTO doubtful_log (face_id, action, created_at) VALUES (?, 'ignored', ?)`).run(faceId, AT);
    testDb.prepare(`INSERT INTO suggestion_repair_log (face_id, created_at) VALUES (?, ?)`).run(faceId, AT);
    testDb.prepare(`INSERT INTO face_repair_skips (face_id) VALUES (?)`).run(faceId);
}
const LOG_TABLES = ['face_flags', 'rematch_log', 'profile_suggestion_log', 'picture_log', 'assignment_repair_log', 'doubtful_log', 'suggestion_repair_log', 'face_repair_skips'];

describe('FaceRemovalRepository', () => {
    beforeEach(() => {
        testDb = new Database(':memory:');
        applyLegacyBaseline(testDb);
        for (const migration of [rematchLogMigration, faceFlagsMigration, profileSuggestionLogMigration, pictureLogMigration, weakScanAssignmentsMigration, doubtfulLogMigration, embeddingNormMigration, weakSuggestionsMigration, embeddingRepairMigration, removedFacesMigration]) {
            migration.up(testDb);
        }
    });
    afterEach(() => testDb.close());

    describe('remove', () => {
        it('leaves only the photo and the box of a removed face, kept as ignored so a rescan does not bring it back', () => {
            seed([{ id: 1, ignored: 1, source: 'user' }, { id: 2 }]);

            const result = FaceRemovalRepository.remove([1, 2], NOW);

            expect(result).toEqual({ removed: 2, refused: 0 });
            for (const id of [1, 2]) {
                expect(face(id)).toMatchObject({
                    photo_id: 1, box_json: BOX, score: 0.9, is_ignored: 1, ignore_source: 'user', removed_at: NOW, is_reference: 0,
                    descriptor: null, descriptor_v2: null, person_id: null, bucket_id: null, suggested_person_id: null, match_distance: null,
                    pose_yaw: null, pose_pitch: null, pose_roll: null, face_quality: null, embedding_norm: null, needs_bucketing: 0, is_confirmed: 0,
                });
            }
        });

        it('refuses a face that belongs to a person and a reference face, and says how many', () => {
            seed([{ id: 1, person: 7 }, { id: 2, reference: 1 }, { id: 3 }]);

            const result = FaceRemovalRepository.remove([1, 2, 3]);

            expect(result).toEqual({ removed: 1, refused: 2 });
            expect(face(1).descriptor).not.toBeNull();
            expect(face(1).person_id).toBe(7);
            expect(face(2).descriptor).not.toBeNull();
            expect(face(3).descriptor).toBeNull();
        });

        it('does nothing for faces that are already removed or do not exist', () => {
            seed([{ id: 1, ignored: 1, source: 'user', removed: true }]);

            expect(FaceRemovalRepository.remove([1, 404])).toEqual({ removed: 0, refused: 0 });
            expect(FaceRemovalRepository.remove([])).toEqual({ removed: 0, refused: 0 });
        });

        it('deletes the log rows of the removed faces and no others', () => {
            seed([{ id: 1 }, { id: 2 }]);
            seedLogs(1);
            seedLogs(2);

            FaceRemovalRepository.remove([1]);

            for (const table of LOG_TABLES) {
                expect(count(table, 1)).toBe(0);
                expect(count(table, 2)).toBe(1);
            }
        });

        it('keeps the log rows of a face it refused', () => {
            seed([{ id: 1, person: 7 }]);
            seedLogs(1);

            FaceRemovalRepository.remove([1]);

            for (const table of LOG_TABLES) expect(count(table, 1)).toBe(1);
        });

        it('brings the face count of the bucket a removed face was in up to date', () => {
            seed([{ id: 1, bucket: 5 }, { id: 2, bucket: 5 }]);

            FaceRemovalRepository.remove([1]);

            const bucket = testDb.prepare('SELECT face_count FROM face_buckets WHERE id = 5').get() as { face_count: number };
            expect(bucket.face_count).toBe(1);
        });

        it('handles more faces than one batch', () => {
            seed(Array.from({ length: 1200 }, (_, i) => ({ id: i + 1 })));

            const result = FaceRemovalRepository.remove(Array.from({ length: 1200 }, (_, i) => i + 1));

            expect(result).toEqual({ removed: 1200, refused: 0 });
            expect((testDb.prepare(`SELECT COUNT(*) AS c FROM faces WHERE removed_at IS NOT NULL`).get() as { c: number }).c).toBe(1200);
        });
    });

    describe('for the one-off clean-up', () => {
        it('counts the ignored faces the clean-up may remove, per source, and leaves out removed, assigned and reference faces', () => {
            seed([
                { id: 1, ignored: 1, source: 'user' }, { id: 2, ignored: 1, source: 'user' }, { id: 3, ignored: 1, source: 'background_verification' },
                { id: 4, ignored: 1, source: 'user', removed: true }, { id: 5, ignored: 1, source: 'user', person: 7 }, { id: 6, ignored: 1, source: 'user', reference: 1 },
                { id: 7 }, { id: 8, ignored: 1, source: null },
            ]);

            expect(FaceRemovalRepository.countIgnoredBySource()).toEqual({ user: 3, background: 1 });
        });

        it('lists the next ids of the chosen sources after a given id, in order, up to a limit', () => {
            seed([
                { id: 1, ignored: 1, source: 'user' }, { id: 2, ignored: 1, source: 'background_verification' }, { id: 3, ignored: 1, source: 'user' },
                { id: 4, ignored: 1, source: 'user', removed: true }, { id: 5, ignored: 1, source: 'user' },
            ]);

            expect(FaceRemovalRepository.nextIgnoredIds(['user'], 0, 2)).toEqual([1, 3]);
            expect(FaceRemovalRepository.nextIgnoredIds(['user'], 3, 10)).toEqual([5]);
            expect(FaceRemovalRepository.nextIgnoredIds(['background_verification'], 0, 10)).toEqual([2]);
            expect(FaceRemovalRepository.nextIgnoredIds([], 0, 10)).toEqual([]);
        });
    });

    describe('the list of removed faces', () => {
        const removeAt = (id: number, at: string) => testDb.prepare('UPDATE faces SET removed_at = ? WHERE id = ?').run(at, id);

        it('lists only removed faces, newest first, with the photo and the box to cut the picture from', () => {
            seed([{ id: 1, ignored: 1, source: 'user', removed: true }, { id: 2, ignored: 1, source: 'background_verification', removed: true }, { id: 3, ignored: 1, source: 'user' }, { id: 4 }]);
            removeAt(1, '2026-12-06T09:00:00Z');
            removeAt(2, '2026-12-06T11:00:00Z');

            const list = FaceRemovalRepository.listRemoved('all', 0, 10);

            expect(list.map(f => f.faceId)).toEqual([2, 1]);
            expect(list[0]).toMatchObject({ photoId: 1, box: { x: 10, y: 20, width: 30, height: 40 }, source: 'background_verification', removedAt: '2026-12-06T11:00:00Z', filePath: 'a.jpg', previewPath: 'a_preview.jpg', photoWidth: 4000, photoHeight: 3000 });
        });

        it('filters by who removed the face (a face with no recorded source counts as ignored by the owner) and pages', () => {
            seed([{ id: 1, ignored: 1, source: 'user', removed: true }, { id: 2, ignored: 1, source: 'background_verification', removed: true }, { id: 3, ignored: 1, source: null, removed: true }]);

            expect(FaceRemovalRepository.listRemoved('user', 0, 10).map(f => f.faceId).sort()).toEqual([1, 3]);
            expect(FaceRemovalRepository.listRemoved('background_verification', 0, 10).map(f => f.faceId)).toEqual([2]);
            expect(FaceRemovalRepository.listRemoved('all', 1, 1)).toHaveLength(1);
        });

        it('counts the removed faces by who removed them', () => {
            seed([{ id: 1, ignored: 1, source: 'user', removed: true }, { id: 2, ignored: 1, source: 'background_verification', removed: true }, { id: 3, ignored: 1, source: null, removed: true }, { id: 4, ignored: 1, source: 'user' }]);

            expect(FaceRemovalRepository.countRemoved()).toEqual({ total: 3, user: 2, background: 1 });
        });
    });

    describe('restoring removed faces', () => {
        it('deletes the removed faces only and says which photos to scan again', () => {
            seed([{ id: 1, ignored: 1, source: 'user', removed: true }, { id: 2, ignored: 1, source: 'user', removed: true }, { id: 3, ignored: 1, source: 'user' }, { id: 4, person: 7 }]);

            const photos = FaceRemovalRepository.restore([1, 2, 3, 4, 404]);

            expect(photos).toEqual({ deleted: 2, photos: [{ photoId: 1, filePath: 'a.jpg' }] });
            expect(testDb.prepare('SELECT id FROM faces ORDER BY id').all()).toEqual([{ id: 3 }, { id: 4 }]);
        });

        it('does nothing for no ids', () => {
            seed([{ id: 1, ignored: 1, source: 'user', removed: true }]);

            expect(FaceRemovalRepository.restore([])).toEqual({ deleted: 0, photos: [] });
            expect(FaceRemovalRepository.countRemoved().total).toBe(1);
        });
    });

    describe('what the rest of the app sees', () => {
        it('keeps removed faces out of the Ignored faces page and its count', () => {
            seed([{ id: 1, ignored: 1, source: 'user' }, { id: 2, ignored: 1, source: 'user', removed: true }]);

            const page = FaceRepository.getIgnoredFaces(1, 50);

            expect(page.faces.map((f: { id: number }) => f.id)).toEqual([1]);
            expect(page.total).toBe(1);
        });

        it('lists only the ignored faces of one source, and counts every source whatever is listed', () => {
            seed([
                { id: 1, ignored: 1, source: 'user' },
                { id: 2, ignored: 1, source: 'background_verification' },
                { id: 3, ignored: 1, source: null }, // ignored before the source was recorded: the owner's
                { id: 4, ignored: 1, source: 'background_verification', removed: true },
                { id: 5, ignored: 0 },
            ]);

            const byCheck = FaceRepository.getIgnoredFaces(1, 50, 'asc', 'background_verification');
            const byOwner = FaceRepository.getIgnoredFaces(1, 50, 'asc', 'user');
            const all = FaceRepository.getIgnoredFaces(1, 50, 'asc');

            expect(byCheck.faces.map((f: { id: number }) => f.id)).toEqual([2]);
            expect(byCheck.total).toBe(1);
            expect(byOwner.faces.map((f: { id: number }) => f.id)).toEqual([1, 3]);
            expect(all.total).toBe(3);
            expect(byCheck.counts).toEqual({ total: 3, user: 2, background: 1 });
        });

        it('does not let a removed face be restored into a face without a description', () => {
            seed([{ id: 1, ignored: 1, source: 'user', removed: true }, { id: 2, ignored: 1, source: 'user' }]);

            FaceRepository.restoreFaces([1, 2]);

            expect(face(1).is_ignored).toBe(1);
            expect(face(2).is_ignored).toBe(0);
        });

        it('counts for the re-check only the ignored faces that still have a description', () => {
            seed([{ id: 1, ignored: 1, source: 'user' }, { id: 2, ignored: 1, source: 'user' }, { id: 3 }]);
            FaceRemovalRepository.remove([2]);

            expect(FaceRemovalRepository.countRecheckable()).toBe(1);
        });
    });
});
