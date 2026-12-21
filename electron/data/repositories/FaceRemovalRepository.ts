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

/** A removed face as the Removed list shows it. */
export interface RemovedFace {
    faceId: number;
    photoId: number;
    box: { x: number; y: number; width: number; height: number };
    score: number | null;
    /** Who ignored the face before it was removed. */
    source: IgnoreSource;
    removedAt: string;
    filePath: string | null;
    previewPath: string | null;
    photoWidth: number | null;
    photoHeight: number | null;
}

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

    /** How many removed faces there are, by who ignored them before they were removed. */
    static countRemoved(): { total: number; user: number; background: number } {
        const rows = getDB().prepare(`SELECT ${SOURCE_OF} AS source, COUNT(*) AS count FROM faces WHERE removed_at IS NOT NULL GROUP BY source`).all() as { source: string; count: number }[];
        const countOf = (source: IgnoreSource) => rows.find(row => row.source === source)?.count ?? 0;
        const user = countOf('user');
        const background = countOf('background_verification');
        return { total: user + background, user, background };
    }

    /** A page of removed faces, the latest removal first, with what is needed to cut the face out of its photo again. */
    static listRemoved(source: 'all' | IgnoreSource, offset: number, limit: number): RemovedFace[] {
        const rows = getDB().prepare(
            `SELECT f.id, f.photo_id, f.box_json, f.score, ${SOURCE_OF} AS source, f.removed_at,
                    p.file_path, p.preview_cache_path, p.width, p.height
             FROM faces f JOIN photos p ON p.id = f.photo_id
             WHERE f.removed_at IS NOT NULL AND (? = 'all' OR ${SOURCE_OF} = ?)
             ORDER BY f.removed_at DESC, f.id DESC LIMIT ? OFFSET ?`,
        ).all(source, source, limit, offset) as {
            id: number; photo_id: number; box_json: string; score: number | null; source: IgnoreSource; removed_at: string;
            file_path: string | null; preview_cache_path: string | null; width: number | null; height: number | null;
        }[];
        return rows.map(row => ({
            faceId: row.id, photoId: row.photo_id, box: JSON.parse(row.box_json), score: row.score, source: row.source, removedAt: row.removed_at,
            filePath: row.file_path, previewPath: row.preview_cache_path, photoWidth: row.width, photoHeight: row.height,
        }));
    }

    /**
     * Deletes removed faces (and only those) so a scan can find them again. Says how many were deleted and which photos hold them.
     * The removed face's description is gone for good; the scan makes a new one.
     */
    static restore(ids: number[]): { deleted: number; photos: { photoId: number; filePath: string }[] } {
        if (ids.length === 0) return { deleted: 0, photos: [] };
        const db = getDB();
        const idsJson = JSON.stringify(ids);
        return db.transaction(() => {
            const rows = db.prepare(
                `SELECT f.id, f.photo_id, p.file_path FROM faces f JOIN photos p ON p.id = f.photo_id
                 WHERE f.removed_at IS NOT NULL AND f.id IN (SELECT value FROM json_each(?))`,
            ).all(idsJson) as { id: number; photo_id: number; file_path: string }[];
            if (rows.length === 0) return { deleted: 0, photos: [] };
            db.prepare(`DELETE FROM faces WHERE removed_at IS NOT NULL AND id IN (SELECT value FROM json_each(?))`).run(JSON.stringify(rows.map(row => row.id)));
            const photos = new Map<number, string>();
            for (const row of rows) photos.set(row.photo_id, row.file_path);
            return { deleted: rows.length, photos: [...photos].map(([photoId, filePath]) => ({ photoId, filePath })) };
        })();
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
