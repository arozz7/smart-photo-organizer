import type { Migration } from './types';

/**
 * `faces.removed_at`: when a face that is not a face was removed (see `FaceRemovalRepository`). A removed face is kept as a tombstone: its photo and
 * box stay so a rescan does not detect it again, everything else is cleared. A new column rather than a new `ignore_source` value because that column
 * has a CHECK constraint that SQLite can only change by rebuilding the whole table. Additive: one nullable column and a small index of the removed.
 */
export const removedFacesMigration: Migration = {
    version: 14,
    name: 'removed_faces',
    up(db) {
        const columns = db.prepare('PRAGMA table_info(faces)').all() as { name: string }[];
        if (!columns.some(column => column.name === 'removed_at')) {
            db.exec('ALTER TABLE faces ADD COLUMN removed_at TEXT');
        }
        db.exec('CREATE INDEX IF NOT EXISTS idx_faces_removed ON faces (removed_at) WHERE removed_at IS NOT NULL');
    },
};
