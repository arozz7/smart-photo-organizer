import { getDB } from '../../db';
import type { FaceFacts } from '../../core/services/junkGroups';
import { VISIBILITY_MODEL, VISIBILITY_WEIGHTS } from '../../core/services/visibilityModel';
import { NON_FACE_KIND } from './FlagRepository';
import { VISIBILITY_KIND } from './VisibilityRepository';
import { CHECK_SUGGESTION_KIND } from './verificationQueries';

interface Row { id: number; score: number | null; yaw: number | null; flagged: number }

/**
 * What the junk-group list needs to know about faces: the detector score, the angle, and whether the vision check says "no clear face" (the background
 * check answered "not a face", or the model and the detector together reach `minLogit`). A face the owner kept in Not a Face? is never flagged.
 * Only faces still waiting in Review Needed are answered for; the ids come as one JSON value, so the number of faces is not limited by SQLite's variables.
 */
export class JunkFactsRepository {
    static facts(ids: number[], minLogit: number): Map<number, FaceFacts> {
        if (ids.length === 0) return new Map();
        const rows = getDB().prepare(`
            SELECT f.id, f.score, f.pose_yaw AS yaw,
                   (NOT EXISTS (SELECT 1 FROM face_flags k WHERE k.face_id = f.id AND k.kind = '${NON_FACE_KIND}' AND k.status = 'dismissed')
                    AND (EXISTS (SELECT 1 FROM face_flags c WHERE c.face_id = f.id AND c.kind = '${CHECK_SUGGESTION_KIND}')
                         OR EXISTS (SELECT 1 FROM face_flags v WHERE v.face_id = f.id AND v.kind = '${VISIBILITY_KIND}' AND v.model = ? AND v.score IS NOT NULL
                                    AND (? * v.score + ? * f.score + ?) >= ?))) AS flagged
            FROM faces f
            WHERE f.id IN (SELECT value FROM json_each(?))
              AND f.person_id IS NULL AND (f.is_ignored = 0 OR f.is_ignored IS NULL) AND f.removed_at IS NULL AND f.is_reference = 0
        `).all(VISIBILITY_MODEL, VISIBILITY_WEIGHTS.model, VISIBILITY_WEIGHTS.detector, VISIBILITY_WEIGHTS.intercept, minLogit, JSON.stringify(ids)) as Row[];
        return new Map(rows.map(row => [row.id, { score: row.score, yaw: row.yaw, flagged: row.flagged === 1 }]));
    }
}
