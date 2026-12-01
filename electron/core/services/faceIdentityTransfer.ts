/**
 * After a clean rescan the old faces are gone: this decides which newly detected face gets which name, by comparing the
 * face descriptors.
 */

/** A new face must be closer than this to the old one to take over its name (the same limit as rotating uses). */
export const SAME_FACE_DISTANCE = 0.35;

export interface NamedBefore {
    person_id: number | null;
    descriptor: number[] | null;
    assignment_source: string | null;
    is_confirmed: number | boolean | null;
}

export interface DetectedNow {
    id: number;
    descriptor: number[] | null;
}

export interface NameTransfer {
    faceId: number;
    personId: number;
    source: string;
    confirmed: boolean;
}

export function planNameTransfer(
    before: NamedBefore[],
    now: DetectedNow[],
    distance: (a: number[], b: number[]) => number,
): { transfers: NameTransfer[]; lost: number; named: number } {
    // Confirmed names choose first.
    const named = before.filter(face => face.person_id).sort((a, b) => Number(!!b.is_confirmed) - Number(!!a.is_confirmed));
    const taken = new Set<number>();
    const transfers: NameTransfer[] = [];

    for (const old of named) {
        if (!old.descriptor?.length) continue;
        let closest: { id: number; distance: number } | null = null;
        for (const face of now) {
            if (taken.has(face.id) || !face.descriptor?.length) continue;
            const apart = distance(old.descriptor, face.descriptor);
            if (apart < SAME_FACE_DISTANCE && (!closest || apart < closest.distance)) closest = { id: face.id, distance: apart };
        }
        if (!closest) continue;
        taken.add(closest.id);
        transfers.push({
            faceId: closest.id,
            personId: old.person_id as number,
            source: old.assignment_source || 'manual_recovered',
            confirmed: !!old.is_confirmed,
        });
    }

    return { transfers, lost: named.length - transfers.length, named: named.length };
}
