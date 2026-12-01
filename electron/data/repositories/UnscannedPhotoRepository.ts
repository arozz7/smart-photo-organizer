import { getDB } from '../../db';

export interface UnscannedPhoto {
    id: number;
    file_path: string;
}

/** Ids per query when asking about a list; far below SQLite's limit on bound values. */
const ID_CHUNK = 500;

/**
 * Never scanned: no record of a scan (successful or not), no faces and no blur score. The library itself is the list of
 * what is waiting, so a crash cannot lose it. The `blur_score` condition must stay as it is: it is the condition of the
 * partial index the queries run on (migration 012).
 */
const NEVER_SCANNED = `
    p.blur_score IS NULL
    AND NOT EXISTS (SELECT 1 FROM scan_history h WHERE h.photo_id = p.id)
    AND NOT EXISTS (SELECT 1 FROM faces f WHERE f.photo_id = p.id)`;

export class UnscannedPhotoRepository {
    /** Never-scanned photos: those waiting, and those whose file is known to be missing (they cannot be scanned). */
    static neverScanned(): { waiting: number; missing: number } {
        return getDB().prepare(
            `SELECT COUNT(*) - COUNT(p.missing_since) AS waiting, COUNT(p.missing_since) AS missing
             FROM photos p WHERE ${NEVER_SCANNED}`,
        ).get() as { waiting: number; missing: number };
    }

    static total(): number {
        return (getDB().prepare('SELECT COUNT(*) AS n FROM photos').get() as { n: number }).n;
    }

    /** The next waiting photos after an id, oldest import first. */
    static page(afterId: number, limit: number): UnscannedPhoto[] {
        return getDB().prepare(
            `SELECT p.id, p.file_path FROM photos p
             WHERE ${NEVER_SCANNED} AND p.missing_since IS NULL AND p.id > ?
             ORDER BY p.id LIMIT ?`,
        ).all(afterId, limit) as UnscannedPhoto[];
    }

    /** Photos that were tried and never succeeded. They are not retried by themselves. */
    static countFailed(): number {
        const row = getDB().prepare(
            `SELECT COUNT(*) AS n FROM photos p
             WHERE p.blur_score IS NULL
               AND EXISTS (SELECT 1 FROM scan_history h WHERE h.photo_id = p.id)
               AND NOT EXISTS (SELECT 1 FROM scan_history h WHERE h.photo_id = p.id AND h.status = 'success')`,
        ).get() as { n: number };
        return row.n;
    }

    /** Which of these photos were never scanned. */
    static among(ids: number[]): number[] {
        const db = getDB();
        const found: number[] = [];
        for (let start = 0; start < ids.length; start += ID_CHUNK) {
            const chunk = ids.slice(start, start + ID_CHUNK);
            const marks = chunk.map(() => '?').join(',');
            const rows = db.prepare(`SELECT p.id FROM photos p WHERE p.id IN (${marks}) AND ${NEVER_SCANNED}`).all(...chunk) as { id: number }[];
            found.push(...rows.map(r => r.id));
        }
        return found;
    }
}
