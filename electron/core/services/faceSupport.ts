/**
 * Does a face look like one of a person's confirmed faces? A person photographed from childhood to old age, in profile
 * and in poor light, has no single "average face": judging every face against one flagged hundreds of correct ones.
 * A face is supported when it is close to at least a few confirmed faces, whatever their age or angle.
 */

/** How many confirmed faces must be close. More than one, so a single wrong confirmed face cannot vouch for another. */
export const SUPPORT_NEIGHBORS = 3;
/** The furthest a confirmed face may be to count (distance between normalised embeddings, 0 to 2). */
export const SUPPORT_LIMIT = 1.0;
/** Below this many confirmed faces there is not enough to judge by neighbours (each also needs three others). */
export const MIN_REFERENCE_FACES = SUPPORT_NEIGHBORS + 1;

export interface DescribedFace {
    id: number;
    descriptor: number[];
}

export interface UnsupportedFace {
    id: number;
    /** The distance to the third closest confirmed face; above SUPPORT_LIMIT. */
    distance: number;
}

function toUnit(descriptor: number[]): Float64Array {
    const out = Float64Array.from(descriptor);
    let sum = 0;
    for (let i = 0; i < out.length; i++) sum += out[i] * out[i];
    const length = Math.sqrt(sum) || 1;
    for (let i = 0; i < out.length; i++) out[i] /= length;
    return out;
}

/**
 * The candidates that fewer than SUPPORT_NEIGHBORS references (other than themselves) are close to. A person can have
 * thousands of references, so a candidate is let go as soon as enough close ones are found; only the doubtful ones are
 * compared with all of them.
 */
export function findUnsupportedFaces(candidates: DescribedFace[], references: DescribedFace[]): UnsupportedFace[] {
    const known = references.map(face => ({ id: face.id, unit: toUnit(face.descriptor) }));
    // For unit vectors, distance <= limit is the same as dot product >= 1 - limit^2 / 2
    const closeDot = 1 - (SUPPORT_LIMIT * SUPPORT_LIMIT) / 2;
    const unsupported: UnsupportedFace[] = [];

    for (const candidate of candidates) {
        const unit = toUnit(candidate.descriptor);
        /** The best dot products seen so far, highest first. */
        const best: number[] = [];
        let close = 0;
        for (let r = 0; r < known.length && close < SUPPORT_NEIGHBORS; r++) {
            const reference = known[r];
            if (reference.id === candidate.id || reference.unit.length !== unit.length) continue;
            let dot = 0;
            for (let i = 0; i < unit.length; i++) dot += unit[i] * reference.unit[i];
            if (dot >= closeDot) close++;
            if (best.length < SUPPORT_NEIGHBORS || dot > best[best.length - 1]) {
                best.push(dot);
                best.sort((a, b) => b - a);
                if (best.length > SUPPORT_NEIGHBORS) best.pop();
            }
        }
        if (close >= SUPPORT_NEIGHBORS) continue;
        const third = best[best.length - 1] ?? -1;
        unsupported.push({ id: candidate.id, distance: Math.sqrt(Math.max(0, 2 - 2 * third)) });
    }
    return unsupported;
}
