import { findJunkGroups, type FaceFacts, type JunkGroup } from './junkGroups';

/** Groups with at least this share of non-faces are listed unless the caller asks for another share. */
export const DEFAULT_MIN_SHARE = 0.8;
const LOWEST_MIN_SHARE = 0.5;
/** The most groups one answer holds (the list is for review by eye; the library holds a few thousand at most). */
export const MAX_GROUPS = 5000;
/** Faces looked up per call (SQLite takes at most 999 values in one statement). */
const FACT_BATCH_SIZE = 900;

export interface JunkGroupDeps {
    /** The groups Review Needed shows (from the remembered grouping), or null when it has not been made yet. */
    groups(): number[][] | null;
    /** The facts of those faces that are still unassigned; faces that are not are left out of the answer. */
    facts(ids: number[]): Map<number, FaceFacts>;
    /** The detector score under which a face looks like a non-face: the cut-off of the Not a Face? list. */
    cutoff(): number;
}

export interface JunkGroupList {
    /** False until Review Needed has made its groups once. */
    ready: boolean;
    groups: JunkGroup[];
    /** The faces in all listed groups. */
    faces: number;
    cutoff: number;
    minShare: number;
}

/** Finds the Review Needed groups that are mostly not faces, so the user can deal with whole groups at once. Changes nothing itself. */
export class JunkGroupService {
    constructor(private readonly deps: JunkGroupDeps) {}

    list(minShare: number = DEFAULT_MIN_SHARE): JunkGroupList {
        const share = Math.min(1, Math.max(LOWEST_MIN_SHARE, minShare));
        const cutoff = this.deps.cutoff();
        const grouped = this.deps.groups();
        if (!grouped) return { ready: false, groups: [], faces: 0, cutoff, minShare: share };

        const facts = new Map<number, FaceFacts>();
        const ids = grouped.flat();
        for (let start = 0; start < ids.length; start += FACT_BATCH_SIZE) {
            for (const [id, fact] of this.deps.facts(ids.slice(start, start + FACT_BATCH_SIZE))) facts.set(id, fact);
        }

        const groups = findJunkGroups(grouped, facts, cutoff, share).slice(0, MAX_GROUPS);
        return { ready: true, groups, faces: groups.reduce((sum, group) => sum + group.faceIds.length, 0), cutoff, minShare: share };
    }
}
