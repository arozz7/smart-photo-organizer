import { UNIT_NORM_LIMIT, WEAK_NORM_LIMIT } from '../repositories/searchIndexFaces';
import type { Migration } from './types';

/** An unassigned, not ignored face with a very weak embedding that still carries a suggested person. */
const WEAK_SUGGESTION = `
    person_id IS NULL
    AND suggested_person_id IS NOT NULL
    AND (is_ignored = 0 OR is_ignored IS NULL)
    AND embedding_norm >= ${UNIT_NORM_LIMIT} AND embedding_norm < ${WEAK_NORM_LIMIT}
`;

/**
 * One-time repair: earlier scans saved suggestions on hands, pumpkins and leaves the detector mistook for faces, drawn by
 * very weak faces that are no longer searched (see `searchIndexFaces`). Only the suggestion is removed; the face stays
 * unassigned, where it was. Its tier is left as it is: setting it to 'unknown' would queue the face for the background vision
 * check (see `verificationQueries`), which can ignore it. What each one held is kept in `suggestion_repair_log`.
 * The library is backed up before this runs.
 */
export const weakSuggestionsMigration: Migration = {
    version: 11,
    name: 'weak_suggestions',
    up(db) {
        db.exec(`
            CREATE TABLE IF NOT EXISTS suggestion_repair_log (
                face_id INTEGER PRIMARY KEY,
                suggested_person_id INTEGER,
                match_distance REAL,
                created_at TEXT NOT NULL
            )
        `);
        db.exec(`
            INSERT OR IGNORE INTO suggestion_repair_log (face_id, suggested_person_id, match_distance, created_at)
            SELECT id, suggested_person_id, match_distance, datetime('now')
            FROM faces WHERE ${WEAK_SUGGESTION}
        `);
        db.exec(`
            UPDATE faces SET suggested_person_id = NULL, match_distance = NULL
            WHERE ${WEAK_SUGGESTION}
        `);
    },
};
