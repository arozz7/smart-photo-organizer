import { getDB } from '../../db';

export interface PhotoToEmbed {
    id: number;
    filePath: string;
    previewPath: string | null;
}

export interface PhotoEmbedding {
    photoId: number;
    vector: Buffer;
}

/** Scanned photos still on disk without an embedding from this model. */
const NEEDING = `FROM photos p
    WHERE p.missing_since IS NULL
      AND p.id IN (SELECT photo_id FROM scan_history WHERE status = 'success')
      AND NOT EXISTS (SELECT 1 FROM photo_embeddings e WHERE e.photo_id = p.id AND e.model = ?)`;

/** The embeddings behind search by description. */
export class PhotoEmbeddingRepository {
    static getPhotosNeedingEmbedding(model: string, skipIds: ReadonlySet<number>, limit: number): PhotoToEmbed[] {
        return getDB()
            .prepare(
                `SELECT p.id, p.file_path AS filePath, p.preview_cache_path AS previewPath ${NEEDING}
                   AND p.id NOT IN (SELECT value FROM json_each(?))
                 ORDER BY p.id DESC
                 LIMIT ?`,
            )
            .all(model, JSON.stringify([...skipIds]), limit) as PhotoToEmbed[];
    }

    static countPhotosNeedingEmbedding(model: string): number {
        return (getDB().prepare(`SELECT COUNT(*) AS n ${NEEDING}`).get(model) as { n: number }).n;
    }

    /** Every stored vector of this model, one at a time: a large library's do not fit comfortably in memory twice. */
    static vectors(model: string): Iterable<{ photoId: number; vector: Buffer }> {
        return getDB()
            .prepare('SELECT photo_id AS photoId, vector FROM photo_embeddings WHERE model = ?')
            .iterate(model) as Iterable<{ photoId: number; vector: Buffer }>;
    }

    /** Stores the vectors in one step, replacing any a photo had. A photo deleted meanwhile is left out. */
    static save(model: string, embeddings: PhotoEmbedding[]): void {
        const db = getDB();
        const insert = db.prepare(
            'INSERT OR REPLACE INTO photo_embeddings (photo_id, model, vector) SELECT id, ?, ? FROM photos WHERE id = ?',
        );
        db.transaction(() => {
            for (const { photoId, vector } of embeddings) insert.run(model, vector, photoId);
        })();
    }
}
