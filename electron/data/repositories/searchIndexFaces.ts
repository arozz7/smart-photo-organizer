/**
 * Which faces the face search index (FAISS) holds, and how strong a stored embedding is.
 *
 * The strength is the length of the embedding as the recognition model wrote it. A clear face is around 21; a picture
 * with very little face in it (a chin from below, the back of an ear) is far weaker, and so are hands, pumpkins and
 * leaves the detector mistook for faces. Weak embeddings all look alike, so a few weak faces confirmed to a person
 * became the nearest match of hundreds of non-faces. They stay assigned to their person; they are only not searched.
 *
 * Around 1 means a second model, since removed, wrote the embedding. It cannot be compared with the others, so such a
 * face is not searched until it has been described again (`EmbeddingRepairRepository`).
 */
export const UNIT_NORM_LIMIT = 1.5;
export const WEAK_NORM_LIMIT = 14;

/** The condition on a face (alias `f`) for its description to be comparable with those of the main model. */
export const COMPARABLE_EMBEDDING = `(f.embedding_norm IS NULL OR f.embedding_norm >= ${UNIT_NORM_LIMIT})`;

export function embeddingNorm(descriptor: Buffer | null | undefined): number | null {
    if (!descriptor || descriptor.byteLength === 0) return null;
    let sum = 0;
    for (let offset = 0; offset + 4 <= descriptor.byteLength; offset += 4) {
        const value = descriptor.readFloatLE(offset);
        sum += value * value;
    }
    return Math.sqrt(sum);
}

/**
 * The condition on a face (alias `f`) for it to be in the index. The index build and the fingerprint the background
 * sync compares it with must use exactly this, or the sync would rebuild for ever. Faces the background re-match
 * assigned and the user has not confirmed yet are suggestions, not part of the set.
 */
export const SEARCH_INDEX_FACE_WHERE = `f.descriptor IS NOT NULL AND f.is_ignored = 0
    AND NOT (f.assignment_source = 'auto_rematch' AND COALESCE(f.is_confirmed, 0) = 0)
    AND (f.embedding_norm IS NULL OR f.embedding_norm >= ${WEAK_NORM_LIMIT})`;
