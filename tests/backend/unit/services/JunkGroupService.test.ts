import { describe, it, expect, vi } from 'vitest';
import { JunkGroupService, DEFAULT_MIN_SHARE, MAX_GROUPS, type JunkGroupDeps } from '../../../../electron/core/services/JunkGroupService';
import type { FaceFacts } from '../../../../electron/core/services/junkGroups';

const junk: FaceFacts = { score: 0.1, yaw: 0, flagged: false };
const fine: FaceFacts = { score: 0.9, yaw: 0, flagged: false };

function service(groups: number[][] | null, known: Record<number, FaceFacts>, extra: Partial<JunkGroupDeps> = {}) {
    const deps: JunkGroupDeps = {
        groups: () => groups,
        facts: ids => new Map(ids.filter(id => known[id]).map(id => [id, known[id]])),
        cutoff: () => 0.55,
        ...extra,
    };
    return new JunkGroupService(deps);
}

describe('JunkGroupService', () => {
    it('says it is not ready while there are no groups yet, so the page can ask the user to open Review Needed once', () => {
        const answer = service(null, {}).list();

        expect(answer).toEqual({ ready: false, groups: [], faces: 0, cutoff: 0.55, minShare: DEFAULT_MIN_SHARE });
    });

    it('lists the junk groups with the number of faces in them, using the detector cut-off the Not a Face? list uses', () => {
        const cutoff = vi.fn(() => 0.5);
        const answer = service([[1, 2], [3, 4, 5]], { 1: junk, 2: junk, 3: fine, 4: fine, 5: junk }, { cutoff }).list();

        expect(answer.ready).toBe(true);
        expect(answer.groups).toEqual([{ faceIds: [1, 2], share: 1 }]);
        expect(answer.faces).toBe(2);
        expect(answer.cutoff).toBe(0.5);
    });

    it('takes the share from the caller, within the allowed range', () => {
        const known = { 1: junk, 2: fine, 3: junk, 4: junk, 5: fine };

        expect(service([[1, 2], [3, 4, 5]], known).list(0.5).groups).toHaveLength(2);
        expect(service([[1, 2], [3, 4, 5]], known).list(0.8).groups).toHaveLength(0);
        expect(service([[1, 2]], known).list(0.1).minShare).toBe(0.5);
        expect(service([[1, 2]], known).list(5).minShare).toBe(1);
    });

    it('asks for the facts of the grouped faces in batches, not one by one', () => {
        const facts = vi.fn((ids: number[]) => new Map(ids.map(id => [id, junk] as [number, FaceFacts])));
        const ids = Array.from({ length: 2500 }, (_, i) => i + 1);

        service([ids.slice(0, 1250), ids.slice(1250)], {}, { facts }).list();

        expect(facts.mock.calls.length).toBeGreaterThan(1);
        expect(facts.mock.calls.length).toBeLessThan(20);
        expect(facts.mock.calls.reduce((sum, [chunk]) => sum + chunk.length, 0)).toBe(2500);
    });

    it('never returns more than the most groups the page can handle', () => {
        const many = Array.from({ length: MAX_GROUPS + 10 }, (_, i) => [i * 2 + 1, i * 2 + 2]);
        const known: Record<number, FaceFacts> = {};
        many.flat().forEach(id => { known[id] = junk; });

        expect(service(many, known).list().groups).toHaveLength(MAX_GROUPS);
    });
});
