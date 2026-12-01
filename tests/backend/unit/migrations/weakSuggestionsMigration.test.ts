import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';
import { embeddingNormMigration } from '../../../../electron/data/migrations/010_embeddingNorm';
import { weakSuggestionsMigration } from '../../../../electron/data/migrations/011_weakSuggestions';
import { MIGRATIONS } from '../../../../electron/data/migrations';

describe('weakSuggestionsMigration', () => {
    let db: Database.Database;
    beforeEach(() => {
        db = new Database(':memory:');
        applyLegacyBaseline(db);
        embeddingNormMigration.up(db);
        db.prepare(`INSERT INTO photos (id, file_path) VALUES (1, 'a.jpg')`).run();
        db.prepare(`INSERT INTO people (id, name) VALUES (1, 'A'), (2, 'B')`).run();
    });
    afterEach(() => db.close());

    interface Seed { id: number; norm: number | null; person?: number; suggested?: number | null; ignored?: number }
    const insert = ({ id, norm, person, suggested = 2, ignored = 0 }: Seed) =>
        db.prepare(`INSERT INTO faces (id, photo_id, person_id, embedding_norm, suggested_person_id, match_distance, confidence_tier, is_ignored, bucket_id, needs_bucketing)
                    VALUES (?, 1, ?, ?, ?, 0.5, 'review', ?, 7, 0)`).run(id, person ?? null, norm, suggested, ignored);
    const face = (id: number) => db.prepare('SELECT person_id, suggested_person_id, match_distance, confidence_tier, is_ignored, bucket_id, needs_bucketing FROM faces WHERE id = ?').get(id);
    const suggestedIds = () => db.prepare('SELECT id FROM faces WHERE suggested_person_id IS NOT NULL ORDER BY id').all().map((r: any) => r.id);

    it('is the latest registered migration', () => {
        expect(weakSuggestionsMigration.version).toBe(11);
        expect(MIGRATIONS[10]).toBe(weakSuggestionsMigration);
    });

    it('removes the saved suggestion from a very weak unassigned face and changes nothing else about it', () => {
        insert({ id: 1, norm: 9 });

        weakSuggestionsMigration.up(db);

        expect(face(1)).toEqual({ person_id: null, suggested_person_id: null, match_distance: null, confidence_tier: 'review', is_ignored: 0, bucket_id: 7, needs_bucketing: 0 });
    });

    it('leaves clear faces, faces of unknown strength, assigned faces and ignored faces alone', () => {
        insert({ id: 1, norm: 21 });
        insert({ id: 2, norm: 14 });
        insert({ id: 3, norm: 1 });
        insert({ id: 4, norm: null });
        insert({ id: 5, norm: 9, person: 1 });
        insert({ id: 6, norm: 9, ignored: 1 });

        weakSuggestionsMigration.up(db);

        expect(suggestedIds()).toEqual([1, 2, 3, 4, 5, 6]);
    });

    it('records what was removed, so it can be put back', () => {
        insert({ id: 1, norm: 9 });
        insert({ id: 2, norm: 21 });

        weakSuggestionsMigration.up(db);

        expect(db.prepare('SELECT face_id, suggested_person_id, match_distance FROM suggestion_repair_log').all())
            .toEqual([{ face_id: 1, suggested_person_id: 2, match_distance: 0.5 }]);
    });

    it('can run twice', () => {
        insert({ id: 1, norm: 9 });
        weakSuggestionsMigration.up(db);

        expect(() => weakSuggestionsMigration.up(db)).not.toThrow();
        expect(db.prepare('SELECT COUNT(*) AS c FROM suggestion_repair_log').get()).toEqual({ c: 1 });
    });
});
