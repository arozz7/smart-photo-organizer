import type { Migration } from './types';

/**
 * For repairing faces described by the removed second model (their stored embedding has length 1, see
 * `searchIndexFaces`): a list of the faces that could not be read again, and an index that answers "which faces are
 * left" without reading every face. Additive: one new table and one index, no change to any data.
 */
export const embeddingRepairMigration: Migration = {
    version: 13,
    name: 'embedding_repair',
    up(db) {
        db.exec(`
            CREATE TABLE IF NOT EXISTS face_repair_skips (face_id INTEGER PRIMARY KEY);
            CREATE INDEX IF NOT EXISTS idx_faces_old_embedding ON faces(is_ignored, photo_id) WHERE embedding_norm < 1.5;
        `);
    },
};
