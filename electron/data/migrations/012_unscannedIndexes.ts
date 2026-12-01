import type { Migration } from './types';

/**
 * Indexes for "which photos were never scanned" (docs/plans/face-check-unscanned-queues-plan.md, part B). Without them the
 * question took 120 to 155 ms on a library of 62,000 photos, on the thread that serves the window; with them, 29 ms to count
 * and about 1 ms for the next batch. Additive: two indexes, no change to any data.
 */
export const unscannedIndexesMigration: Migration = {
    version: 12,
    name: 'unscanned_indexes',
    up(db) {
        db.exec(`
            CREATE INDEX IF NOT EXISTS idx_scan_history_photo ON scan_history(photo_id);
            CREATE INDEX IF NOT EXISTS idx_photos_without_blur_score ON photos(id) WHERE blur_score IS NULL;
        `);
    },
};
