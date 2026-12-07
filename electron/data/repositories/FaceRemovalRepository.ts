import { getDB } from '../../db';
import { BucketRepository } from './BucketRepository';

export interface RemovalResult {
    /** Faces turned into tombstones now. */
    removed: number;
    /** Faces left alone because they belong to a person or are reference faces. */
    refused: number;
}

/** Who ignored a face: the owner (also faces ignored before the source was recorded) or the background check. */
export type IgnoreSource = 'user' | 'background_verification';

/** Ignored faces the one-off clean-up may remove: not removed yet, not a person's face, not a reference face. */
const CLEANABLE = `is_ignored = 1 AND removed_at IS NULL AND person_id IS NULL AND is_reference = 0`;
const SOURCE_OF = `COALESCE(ignore_source, 'user')`;

/** Faces handled per transaction, so a long run holds the database only briefly each time. */
const BATCH_SIZE = 500;

/** Tables that remember something about a face by its id (no foreign keys): the rows of a removed face go with it. Fixed list, never user input. */
const FACE_LOG_TABLES = [
    'face_flags', 'rematch_log', 'profile_suggestion_log', 'picture_log',
    'assignment_repair_log', 'doubtful_log', 'suggestion_repair_log', 'face_repair_skips',
] as const;

const ELIGIBLE = 'id IN (SELECT value FROM json_each(?)) AND person_id IS NULL AND is_reference = 0 AND removed_at IS NULL';

/**
 * Removing a face that is not a face. The record stays as a tombstone (photo, box and score, ignored, with `removed_at` set) because the scanner uses ignored boxes as
 * its rejection memory; everything else about the face is cleared, and it never appears in a list, count or search again. Irreversible: the
 * description is gone (see the Removed list for the way back, which scans the photo again).
 */
export class FaceRemovalRepository {
    /** Removes the faces that belong to nobody and are not reference faces; the rest are counted as refused. Faces already removed or unknown are skipped. */
    static remove(ids: number[], now: string = new Date().toISOString()): RemovalResult {
        const result: RemovalResult = { removed: 0, refused: 0 };
        for (let start = 0; start < ids.length; start += BATCH_SIZE) {
            const batch = this.removeBatch(ids.slice(start, start + BATCH_SIZE), now);
            result.removed += batch.removed;
            result.refused += batch.refused;
        }
        return result;
    }

    /** Ignored faces that still have a description: what the re-check of ignored faces goes through. */
    static countRecheckable(): number {
        const row = getDB().prepare('SELECT COUNT(*) AS count FROM faces WHERE is_ignored = 1 AND descriptor IS NOT NULL').get() as { count: number };
        return row.count;
    }

    /** How many ignored faces the clean-up may remove, by who ignored them. */
    static countIgnoredBySource(): { user: number; background: number } {
        const rows = getDB().prepare(`SELECT ${SOURCE_OF} AS source, COUNT(*) AS count FROM faces WHERE ${CLEANABLE} GROUP BY source`).all() as { source: string; count: number }[];
        const countOf = (source: IgnoreSource) => rows.find(row => row.source === source)?.count ?? 0;
        return { user: countOf('user'), background: countOf('background_verification') };
    }

    /** The next ids (after `afterId`, in order) of ignored faces from the given sources that the clean-up may remove. */
    static nextIgnoredIds(sources: IgnoreSource[], afterId: number, limit: number): number[] {
        if (sources.length === 0) return [];
        const rows = getDB().prepare(
            `SELECT id FROM faces WHERE ${CLEANABLE} AND ${SOURCE_OF} IN (SELECT value FROM json_each(?)) AND id > ? ORDER BY id LIMIT ?`,
        ).all(JSON.stringify(sources), afterId, limit) as { id: number }[];
        return rows.map(row => row.id);
    }

    private static removeBatch(ids: number[], now: string): RemovalResult {
        const db = getDB();
        const idsJson = JSON.stringify(ids);

        return db.transaction((): RemovalResult => {
            const eligible = db.prepare(`SELECT id, bucket_id FROM faces WHERE ${ELIGIBLE}`).all(idsJson) as { id: number; bucket_id: number | null }[];
            const known = db.prepare(`SELECT COUNT(*) AS count FROM faces WHERE id IN (SELECT value FROM json_each(?)) AND removed_at IS NULL`).get(idsJson) as { count: number };
            if (eligible.length === 0) return { removed: 0, refused: known.count };

            const eligibleJson = JSON.stringify(eligible.map(face => face.id));
            db.prepare(`
                UPDATE faces
                SET descriptor = NULL, descriptor_v2 = NULL, embedding_norm = NULL, person_id = NULL, bucket_id = NULL, needs_bucketing = 0,
                    suggested_person_id = NULL, match_distance = NULL, confidence_tier = 'unknown', is_confirmed = 0,
                    pose_yaw = NULL, pose_pitch = NULL, pose_roll = NULL, face_quality = NULL,
                    era_id = NULL, estimated_age = NULL, gender = NULL, age_failure_reason = NULL,
                    is_ignored = 1, ignore_source = COALESCE(ignore_source, 'user'), removed_at = ?
                WHERE id IN (SELECT value FROM json_each(?))
            `).run(now, eligibleJson);
            for (const table of FACE_LOG_TABLES) {
                db.prepare(`DELETE FROM ${table} WHERE face_id IN (SELECT value FROM json_each(?))`).run(eligibleJson);
            }
            for (const bucketId of new Set(eligible.map(face => face.bucket_id).filter((id): id is number => id !== null))) {
                BucketRepository.updateFaceCount(bucketId);
            }
            return { removed: eligible.length, refused: known.count - eligible.length };
        })();
    }
}
