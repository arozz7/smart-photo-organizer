import { describe, it, expect, beforeEach, vi } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';
import { faceFlagsMigration } from '../../../../electron/data/migrations/003_faceFlags';
import { removedFacesMigration } from '../../../../electron/data/migrations/014_removedFaces';
import { rematchLogMigration } from '../../../../electron/data/migrations/002_rematchLog';
import { profileSuggestionLogMigration } from '../../../../electron/data/migrations/004_profileSuggestionLog';
import { pictureLogMigration } from '../../../../electron/data/migrations/005_pictureLog';
import { weakScanAssignmentsMigration } from '../../../../electron/data/migrations/007_weakScanAssignments';
import { doubtfulLogMigration } from '../../../../electron/data/migrations/008_doubtfulLog';
import { embeddingNormMigration } from '../../../../electron/data/migrations/010_embeddingNorm';
import { weakSuggestionsMigration } from '../../../../electron/data/migrations/011_weakSuggestions';
import { embeddingRepairMigration } from '../../../../electron/data/migrations/013_embeddingRepair';
import { VISIBILITY_MODEL, VISIBILITY_WEIGHTS } from '../../../../electron/core/services/visibilityModel';

let testDb: Database.Database;
vi.mock('../../../../electron/db', () => ({ getDB: () => testDb }));

import { JunkFactsRepository } from '../../../../electron/data/repositories/JunkFactsRepository';

const AT = '2026-12-07T08:00:00Z';
const BOX = JSON.stringify({ x: 1, y: 2, width: 3, height: 4 });

interface Seed { id: number; score?: number; yaw?: number | null; person?: number; ignored?: number; removed?: boolean; reference?: number }
function face(f: Seed) {
    testDb.prepare('INSERT OR IGNORE INTO photos (id, file_path) VALUES (1, ?)').run('a.jpg');
    if (f.person) testDb.prepare('INSERT OR IGNORE INTO people (id, name) VALUES (?, ?)').run(f.person, `P${f.person}`);
    testDb.prepare(`INSERT INTO faces (id, photo_id, box_json, descriptor, score, pose_yaw, person_id, is_ignored, is_reference, removed_at) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(f.id, BOX, Buffer.alloc(8), f.score ?? 0.9, f.yaw === undefined ? 0 : f.yaw, f.person ?? null, f.ignored ?? 0, f.reference ?? 0, f.removed ? AT : null);
}
const flag = (faceId: number, kind: string, status = 'suggested', score: number | null = null, model: string | null = null) =>
    testDb.prepare('INSERT INTO face_flags (face_id, kind, score, model, status, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(faceId, kind, score, model, status, AT);

/** The model answer that, with the detector score, gives exactly this log-odds. */
const modelAnswerFor = (logit: number, detector: number) => (logit - VISIBILITY_WEIGHTS.detector * detector - VISIBILITY_WEIGHTS.intercept) / VISIBILITY_WEIGHTS.model;

describe('JunkFactsRepository', () => {
    beforeEach(() => {
        testDb = new Database(':memory:');
        applyLegacyBaseline(testDb);
        for (const m of [rematchLogMigration, faceFlagsMigration, profileSuggestionLogMigration, pictureLogMigration, weakScanAssignmentsMigration, doubtfulLogMigration, embeddingNormMigration, weakSuggestionsMigration, embeddingRepairMigration, removedFacesMigration]) m.up(testDb);
    });

    it('gives the score and the angle of the faces still waiting in Review Needed, and leaves out all the others', () => {
        face({ id: 1, score: 0.42, yaw: 12 });
        face({ id: 2, person: 5 });
        face({ id: 3, ignored: 1 });
        face({ id: 4, removed: true });
        face({ id: 5, reference: 1 });

        const facts = JunkFactsRepository.facts([1, 2, 3, 4, 5, 99], 0);

        expect([...facts.keys()]).toEqual([1]);
        expect(facts.get(1)).toEqual({ score: 0.42, yaw: 12, flagged: false });
    });

    it('keeps an unknown angle unknown', () => {
        face({ id: 1, yaw: null });

        expect(JunkFactsRepository.facts([1], 0).get(1)!.yaw).toBeNull();
    });

    it('flags a face the background check answered "not a face" for', () => {
        face({ id: 1 });
        face({ id: 2 });
        flag(1, 'check_non_face');

        const facts = JunkFactsRepository.facts([1, 2], 0);

        expect(facts.get(1)!.flagged).toBe(true);
        expect(facts.get(2)!.flagged).toBe(false);
    });

    it('does not flag a face the owner kept', () => {
        face({ id: 1 });
        flag(1, 'check_non_face');
        flag(1, 'non_face', 'dismissed');

        expect(JunkFactsRepository.facts([1], 0).get(1)!.flagged).toBe(false);
    });

    it('flags a face whose model-and-detector likelihood reaches the line, and not one under it', () => {
        face({ id: 1, score: 0.8 });
        face({ id: 2, score: 0.8 });
        face({ id: 3, score: 0.8 });
        flag(1, 'face_visibility', 'suggested', modelAnswerFor(1.0, 0.8), VISIBILITY_MODEL);
        flag(2, 'face_visibility', 'suggested', modelAnswerFor(-1.0, 0.8), VISIBILITY_MODEL);
        flag(3, 'face_visibility', 'suggested', modelAnswerFor(5, 0.8), 'an-older-model');

        const facts = JunkFactsRepository.facts([1, 2, 3], 0.5);

        expect(facts.get(1)!.flagged).toBe(true);
        expect(facts.get(2)!.flagged).toBe(false);
        expect(facts.get(3)!.flagged).toBe(false);
    });

    it('answers for many ids at once', () => {
        for (let id = 1; id <= 1200; id++) face({ id });

        expect(JunkFactsRepository.facts(Array.from({ length: 1200 }, (_, i) => i + 1), 0).size).toBe(1200);
    });
});
