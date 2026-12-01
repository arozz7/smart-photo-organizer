import { embeddingNorm } from '../repositories/searchIndexFaces';
import type { Migration } from './types';

/** Faces read and updated at a time, so a library of any size does not sit in memory at once. */
const BATCH = 2000;

/**
 * `faces.embedding_norm`: the strength of each stored embedding (see `searchIndexFaces`), so that very weak faces can
 * be left out of the search index. Filled here for the faces already stored; new faces get it when they are saved.
 * Additive: one new column.
 */
export const embeddingNormMigration: Migration = {
    version: 10,
    name: 'embedding_norm',
    up(db) {
        const columns = db.prepare('PRAGMA table_info(faces)').all() as { name: string }[];
        if (!columns.some(column => column.name === 'embedding_norm')) {
            db.exec('ALTER TABLE faces ADD COLUMN embedding_norm REAL');
        }
        const read = db.prepare('SELECT id, descriptor FROM faces WHERE id > ? AND descriptor IS NOT NULL AND embedding_norm IS NULL ORDER BY id LIMIT ?');
        const write = db.prepare('UPDATE faces SET embedding_norm = ? WHERE id = ?');
        let lastId = 0;
        for (;;) {
            const rows = read.all(lastId, BATCH) as { id: number; descriptor: Buffer }[];
            if (rows.length === 0) return;
            for (const row of rows) write.run(embeddingNorm(row.descriptor), row.id);
            lastId = rows[rows.length - 1].id;
        }
    },
};
