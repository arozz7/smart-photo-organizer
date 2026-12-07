/**
 * Which Review Needed groups are mostly not faces. A face "looks like a non-face" when the detector was unsure of it (score under the cut-off the
 * Not a Face? list uses) or the vision check flagged it. A face turned 45 degrees or more never counts: real side views score low and the model
 * leans against them, which is why the Not a Face? list keeps them in Review Needed too.
 */

/** The same line as `TURNED_YAW_DEGREES` in FlagRepository (kept here so this file needs no database). */
export const TURNED_YAW = 45;

/** What is known about a face that is still unassigned. */
export interface FaceFacts {
    score: number | null;
    yaw: number | null;
    /** The vision check said "no clear face" (and the owner has not dismissed it). */
    flagged: boolean;
}

export interface JunkGroup {
    /** Every face of the group that is still unassigned, not only the junk ones: the user sees all of them. */
    faceIds: number[];
    /** The part of the group that looks like non-faces, 0 to 1. */
    share: number;
}

export function isLikelyNotFace(face: FaceFacts, cutoff: number): boolean {
    if (face.yaw !== null && Math.abs(face.yaw) >= TURNED_YAW) return false;
    if (face.flagged) return true;
    return face.score !== null && face.score < cutoff;
}

/** The groups where at least `minShare` of the faces look like non-faces: the worst first, then the larger. Faces without facts (gone since) are left out. */
export function findJunkGroups(groups: readonly (readonly number[])[], facts: ReadonlyMap<number, FaceFacts>, cutoff: number, minShare: number): JunkGroup[] {
    const found: JunkGroup[] = [];
    for (const group of groups) {
        const live = group.filter(id => facts.has(id));
        if (live.length === 0) continue;
        const junk = live.filter(id => isLikelyNotFace(facts.get(id)!, cutoff)).length;
        const share = junk / live.length;
        if (share >= minShare) found.push({ faceIds: live, share });
    }
    return found.sort((a, b) => b.share - a.share || b.faceIds.length - a.faceIds.length);
}
