/**
 * When may a whole group carry a "this looks like <person>" suggestion?
 *
 * One weak match on one face is not enough: a group of 74 faces, most of them food or hands, was named after a person because a single face
 * of it landed near them by chance. A group is named only when enough of the faces looked at agree on the same person. Shared by the main
 * process and the window.
 */

/** Faces that must agree on the person (a group smaller than this needs all of its faces to agree). */
export const MIN_AGREEING_FACES = 3;

/** Share of the faces looked at that must agree. */
export const MIN_AGREEING_SHARE = 0.5;

export interface AgreedPerson {
    personId: number;
    agreeing: number;
    sampled: number;
}

/** The person the faces agree on, or null. One entry per face looked at: its matched person, or null/undefined when it matched nobody. */
export function agreedPerson(votes: ReadonlyArray<number | null | undefined>): AgreedPerson | null {
    const sampled = votes.length;
    if (sampled === 0) return null;

    const counts = new Map<number, number>();
    for (const vote of votes) {
        if (vote) counts.set(vote, (counts.get(vote) ?? 0) + 1);
    }

    let best: AgreedPerson | null = null;
    for (const [personId, agreeing] of counts) {
        if (!best || agreeing > best.agreeing) best = { personId, agreeing, sampled };
    }
    if (!best) return null;

    const enough = best.agreeing >= Math.min(MIN_AGREEING_FACES, sampled) && best.agreeing / sampled >= MIN_AGREEING_SHARE;
    return enough ? best : null;
}

/** Up to `count` items spaced evenly over the whole list (the first and then every n-th), so the sample is not just the start of the group. */
export function spreadSample<T>(items: readonly T[], count: number): T[] {
    if (items.length <= count) return [...items];
    const step = items.length / count;
    return Array.from({ length: count }, (_, i) => items[Math.floor(i * step)]);
}
