import { getDB } from '../../db';
import { FlagRepository, NON_FACE_KIND, TURNED_YAW_DEGREES, toNonFaceTile, type NonFaceTile, type NonFaceTileRow } from './FlagRepository';
import { CHECK_SUGGESTION_KIND } from './verificationQueries';

/** Ids per query when checking or updating a batch; far below SQLite's limit on bound values. */
const ID_CHUNK = 500;

/**
 * The queries start from the saved answers and look each face up by its id. Starting from `faces` visited every unassigned
 * face and took 0.6 to 1 second on a library of 164,000 faces, on the thread that serves the window.
 */
const FROM_ANSWERS = 'FROM face_flags c CROSS JOIN faces f ON f.id = c.face_id';

/** An answered "no" for a face that the user has not decided about, assigned or ignored. */
const IS_SUGGESTION = `
    c.kind = '${CHECK_SUGGESTION_KIND}'
    AND f.person_id IS NULL
    AND (f.is_ignored = 0 OR f.is_ignored IS NULL)
    AND NOT EXISTS (SELECT 1 FROM face_flags g WHERE g.face_id = f.id AND g.kind = '${NON_FACE_KIND}' AND g.status = 'dismissed')
`;

const marks = (items: unknown[]) => items.map(() => '?').join(',');

/**
 * The background face check's "not a face" answers, kept as suggestions in `face_flags`. The check never changes the face:
 * the user does, from Not a Face? > Background check, with the same ignore, keep and undo as the other lists there.
 */
export class CheckSuggestionRepository {
    /** Saves one answer; a second one for the same face changes nothing. */
    static record(faceId: number, at: string): void {
        getDB().prepare(
            `INSERT OR IGNORE INTO face_flags (face_id, kind, score, model, status, created_at)
             SELECT id, '${CHECK_SUGGESTION_KIND}', score, 'vision_model', 'suggested', ? FROM faces WHERE id = ?`,
        ).run(at, faceId);
    }

    static count(): { total: number; turned: number } {
        return getDB().prepare(`
            SELECT COUNT(*) AS total, COALESCE(SUM(ABS(f.pose_yaw) >= ${TURNED_YAW_DEGREES}), 0) AS turned
            ${FROM_ANSWERS} WHERE ${IS_SUGGESTION}
        `).get() as { total: number; turned: number };
    }

    /** The suggestions, lowest detector score first, `limit` at a time. */
    static list(offset: number, limit: number): NonFaceTile[] {
        const rows = getDB().prepare(`
            SELECT f.id, f.score, f.face_quality, f.blur_score, f.pose_yaw, f.pose_pitch, f.box_json, f.photo_id,
                   p.file_path, p.preview_cache_path, p.width, p.height
            ${FROM_ANSWERS}
            LEFT JOIN photos p ON p.id = f.photo_id
            WHERE ${IS_SUGGESTION}
            ORDER BY f.score ASC, f.id ASC
            LIMIT ? OFFSET ?
        `).all(limit, offset) as NonFaceTileRow[];
        return rows.map(toNonFaceTile);
    }

    /** Ignores, as the user's own choice, the faces that are still suggestions (undone like the other lists). */
    static ignore(ids: number[], at: string): number[] {
        return getDB().transaction(() => FlagRepository.ignoreEligible(this.stillSuggested(ids), at))();
    }

    /** "These are faces": they are not offered again, and an uncertain one joins the faces to review. Returns how many. */
    static keep(ids: number[], at: string): number {
        const db = getDB();
        return db.transaction(() => {
            const eligible = this.stillSuggested(ids);
            const kept = FlagRepository.dismissEligible(eligible, at);
            const confirm = db.prepare(
                `UPDATE faces SET entity_type = 'human', verification_attempts = MAX(COALESCE(verification_attempts, 0), 1)
                 WHERE id = ? AND entity_type = 'suspect'`,
            );
            for (const id of eligible) confirm.run(id);
            return kept;
        })();
    }

    private static stillSuggested(ids: number[]): number[] {
        const db = getDB();
        const found: number[] = [];
        for (let start = 0; start < ids.length; start += ID_CHUNK) {
            const chunk = ids.slice(start, start + ID_CHUNK);
            const rows = db.prepare(`SELECT f.id ${FROM_ANSWERS} WHERE c.face_id IN (${marks(chunk)}) AND ${IS_SUGGESTION}`).all(...chunk) as { id: number }[];
            found.push(...rows.map(r => r.id));
        }
        return found;
    }
}
