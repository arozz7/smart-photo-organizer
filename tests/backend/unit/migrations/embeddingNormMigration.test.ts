import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';
import { embeddingNormMigration } from '../../../../electron/data/migrations/010_embeddingNorm';
import { MIGRATIONS } from '../../../../electron/data/migrations';

/** A descriptor whose length (norm) is exactly `norm`. */
const descriptor = (norm: number) => Buffer.from(new Float32Array([norm, 0, 0, 0]).buffer);

describe('embeddingNormMigration', () => {
    let db: Database.Database;
    beforeEach(() => {
        db = new Database(':memory:');
        applyLegacyBaseline(db);
        db.prepare(`INSERT INTO photos (id, file_path) VALUES (1, 'a.jpg')`).run();
    });
    afterEach(() => db.close());

    const insert = (id: number, blob: Buffer | null) => db.prepare('INSERT INTO faces (id, photo_id, descriptor) VALUES (?, 1, ?)').run(id, blob);
    const norms = () => db.prepare('SELECT embedding_norm AS n FROM faces ORDER BY id').all().map((r: any) => r.n);

    it('is registered as migration 10', () => {
        expect(embeddingNormMigration.version).toBe(10);
        expect(MIGRATIONS[9]).toBe(embeddingNormMigration);
    });

    it('records the embedding strength of every stored face, leaving faces without a descriptor empty', () => {
        insert(1, descriptor(21));
        insert(2, null);
        insert(3, descriptor(9));

        embeddingNormMigration.up(db);

        expect(norms()).toEqual([21, null, 9]);
    });

    it('covers more faces than one batch', () => {
        const many = db.transaction(() => { for (let i = 1; i <= 4500; i++) insert(i, descriptor(2)); });
        many();

        embeddingNormMigration.up(db);

        expect((db.prepare('SELECT COUNT(*) AS c FROM faces WHERE embedding_norm = 2').get() as { c: number }).c).toBe(4500);
    });

    it('can run twice', () => {
        insert(1, descriptor(21));
        embeddingNormMigration.up(db);

        expect(() => embeddingNormMigration.up(db)).not.toThrow();
        expect(norms()).toEqual([21]);
    });
});
