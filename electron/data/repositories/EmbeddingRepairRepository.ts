/**
 * The faces still described by the removed second model, and the saving of their new descriptions. Such an embedding
 * has length 1, which no embedding of the main model has (see `searchIndexFaces`).
 */
import { getDB } from '../../db';
import { normalizeOrientation } from '../../scanning/imageMetadata';
import { AppStateRepository } from './AppStateRepository';
import { BucketRepository } from './BucketRepository';
import { embeddingNorm, UNIT_NORM_LIMIT, WEAK_NORM_LIMIT } from './searchIndexFaces';

export interface FaceBox { x: number; y: number; width: number; height: number }

export interface RepairPhoto {
    photoId: number;
    filePath: string;
    /** EXIF orientation, 1 to 8. */
    orientation: number;
    faces: { id: number; box: FaceBox }[];
}

export interface RepairedFace { faceId: number; descriptor: number[] }

const PEOPLE_KEY = 'face_repair_people';
const INDEX_KEY = 'face_repair_index_stale';
const REGROUPED_KEY = 'face_repair_regrouped';
const DESCRIPTION_LENGTH = 512;
/** The removed model described the faces below this sharpness score, so only those can have been repaired. */
const REMOVED_MODEL_BLUR_LIMIT = 50;

// Written as the index of migration 013 is, so the index can answer it.
const OLD = `f.embedding_norm < ${UNIT_NORM_LIMIT}`;
const NOT_SET_ASIDE = `NOT EXISTS (SELECT 1 FROM face_repair_skips s WHERE s.face_id = f.id)`;

export class EmbeddingRepairRepository {
    static counts(): { waiting: number; skipped: number } {
        const db = getDB();
        const count = (where: string) =>
            (db.prepare(`SELECT COUNT(*) AS n FROM faces f WHERE ${OLD} AND ${where}`).get() as { n: number }).n;
        return { waiting: count(NOT_SET_ASIDE), skipped: count(`NOT (${NOT_SET_ASIDE})`) };
    }

    /** The next photo with faces to repair; photos with faces that are not ignored come first. */
    static nextPhoto(): RepairPhoto | null {
        const db = getDB();
        const photo = db.prepare(`
            SELECT p.id, p.file_path, p.metadata_json FROM faces f JOIN photos p ON p.id = f.photo_id
            WHERE ${OLD} AND ${NOT_SET_ASIDE}
            ORDER BY f.is_ignored, f.photo_id LIMIT 1
        `).get() as { id: number; file_path: string; metadata_json: string | null } | undefined;
        if (!photo) return null;

        const rows = db.prepare(`SELECT f.id, f.box_json FROM faces f WHERE f.photo_id = ? AND ${OLD} AND ${NOT_SET_ASIDE} ORDER BY f.id`)
            .all(photo.id) as { id: number; box_json: string | null }[];
        return {
            photoId: photo.id,
            filePath: photo.file_path,
            orientation: orientationOf(photo.metadata_json),
            faces: rows.map(row => ({ id: row.id, box: parseBox(row.box_json) })),
        };
    }

    /**
     * Saves one photo's result in one transaction: new descriptions, the faces that could not be read, and what has to be
     * brought up to date afterwards (the people's averages and the search index).
     */
    static save(repaired: RepairedFace[], notRead: number[]): void {
        const db = getDB();
        db.transaction(() => {
            const find = db.prepare(`SELECT f.person_id, f.is_ignored FROM faces f WHERE f.id = ? AND ${OLD}`);
            const describe = db.prepare('UPDATE faces SET descriptor = ?, embedding_norm = ?, bucket_id = NULL WHERE id = ?');
            const regroup = db.prepare('UPDATE faces SET suggested_person_id = NULL, match_distance = NULL, needs_bucketing = ? WHERE id = ?');
            const people = new Set<number>();
            const skipped = [...notRead];
            let changed = 0;

            for (const { faceId, descriptor } of repaired) {
                const face = find.get(faceId) as { person_id: number | null; is_ignored: number | null } | undefined;
                if (!face) continue;
                if (descriptor.length !== DESCRIPTION_LENGTH) {
                    skipped.push(faceId);
                    continue;
                }
                const stored = Buffer.from(new Float32Array(descriptor).buffer);
                describe.run(stored, embeddingNorm(stored), faceId);
                if (face.person_id === null) regroup.run(face.is_ignored ? 0 : 1, faceId);
                else people.add(face.person_id);
                changed++;
            }
            for (const personId of setAside(skipped)) people.add(personId);
            BucketRepository.deleteOrphanBuckets();

            if (changed > 0) AppStateRepository.setFlag(INDEX_KEY, '1');
            if (people.size > 0) writePeople([...new Set([...this.pendingPeople(), ...people])]);
        })();
    }

    /** Offers the faces that could not be read again. */
    static clearSkips(): void {
        getDB().prepare('DELETE FROM face_repair_skips').run();
    }

    static pendingPeople(): number[] {
        return JSON.parse(AppStateRepository.getFlag(PEOPLE_KEY) ?? '[]') as number[];
    }

    static clearPendingPerson(personId: number): void {
        writePeople(this.pendingPeople().filter(id => id !== personId));
    }

    /**
     * Sends the repaired faces that are in no group back to grouping, and notes that this is done. Grouping takes faces
     * as the repair saves them, too few at a time to find the ones that belong together. Faces too weak to compare, and
     * faces not repaired, are left out. Returns the number of faces sent.
     */
    static regroup(): number {
        const db = getDB();
        return db.transaction(() => {
            const { changes } = db.prepare(`
                UPDATE faces SET needs_bucketing = 1
                WHERE blur_score < ? AND embedding_norm >= ? AND person_id IS NULL
                  AND (is_ignored = 0 OR is_ignored IS NULL) AND bucket_id IS NULL AND needs_bucketing = 0
            `).run(REMOVED_MODEL_BLUR_LIMIT, WEAK_NORM_LIMIT);
            AppStateRepository.setFlag(REGROUPED_KEY, 'yes');
            return changes;
        })();
    }

    static isRegrouped(): boolean {
        return AppStateRepository.getFlag(REGROUPED_KEY) === 'yes';
    }

    static clearRegrouped(): void {
        AppStateRepository.setFlag(REGROUPED_KEY, 'no');
    }

    static isIndexStale(): boolean {
        return AppStateRepository.getFlag(INDEX_KEY) === '1';
    }

    static clearIndexStale(): void {
        AppStateRepository.setFlag(INDEX_KEY, '0');
    }
}

function writePeople(ids: number[]): void {
    AppStateRepository.setFlag(PEOPLE_KEY, JSON.stringify(ids));
}

/**
 * Notes the faces as set aside and changes nothing about them. Returns the people they belong to, whose averages are
 * then worked out again without them.
 */
function setAside(faceIds: number[]): number[] {
    const db = getDB();
    const note = db.prepare('INSERT OR IGNORE INTO face_repair_skips (face_id) VALUES (?)');
    const owner = db.prepare('SELECT person_id FROM faces WHERE id = ?');
    const people: number[] = [];
    for (const faceId of faceIds) {
        note.run(faceId);
        const face = owner.get(faceId) as { person_id: number | null } | undefined;
        if (face?.person_id != null) people.push(face.person_id);
    }
    return people;
}

function parseBox(json: string | null): FaceBox {
    try {
        const box = JSON.parse(json ?? '') as FaceBox;
        if ([box.x, box.y, box.width, box.height].every(Number.isFinite)) return box;
    } catch { /* an unreadable box matches nothing, so the face is set aside */ }
    return { x: 0, y: 0, width: 0, height: 0 };
}

function orientationOf(metadataJson: string | null): number {
    try {
        return normalizeOrientation((JSON.parse(metadataJson ?? '{}') as { Orientation?: unknown }).Orientation);
    } catch {
        return 1;
    }
}
