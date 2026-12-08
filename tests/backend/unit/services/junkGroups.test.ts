import { describe, it, expect } from 'vitest';
import { isLikelyNotFace, findJunkGroups, TURNED_YAW, type FaceFacts } from '../../../../electron/core/services/junkGroups';

const facts = (entries: [number, Partial<FaceFacts>][]) => new Map<number, FaceFacts>(entries.map(([id, f]) => [id, { score: 0.9, yaw: 0, flagged: false, ...f }]));

describe('isLikelyNotFace', () => {
    const cutoff = 0.55;

    it('is true for a face under the detector cut-off', () => {
        expect(isLikelyNotFace({ score: 0.4, yaw: 0, flagged: false }, cutoff)).toBe(true);
    });

    it('is false for a face at or over the cut-off', () => {
        expect(isLikelyNotFace({ score: 0.55, yaw: 0, flagged: false }, cutoff)).toBe(false);
        expect(isLikelyNotFace({ score: 0.9, yaw: 0, flagged: false }, cutoff)).toBe(false);
    });

    it('is true for a face the face check flagged, whatever its score', () => {
        expect(isLikelyNotFace({ score: 0.95, yaw: 0, flagged: true }, cutoff)).toBe(true);
    });

    it('is never true for a face turned 45 degrees or more: real side views score low and the model leans against them', () => {
        expect(isLikelyNotFace({ score: 0.2, yaw: TURNED_YAW, flagged: false }, cutoff)).toBe(false);
        expect(isLikelyNotFace({ score: 0.9, yaw: -TURNED_YAW, flagged: true }, cutoff)).toBe(false);
        expect(isLikelyNotFace({ score: 0.2, yaw: TURNED_YAW - 1, flagged: false }, cutoff)).toBe(true);
    });

    it('does not guess when the score or the angle is unknown', () => {
        expect(isLikelyNotFace({ score: null, yaw: null, flagged: false }, cutoff)).toBe(false);
        expect(isLikelyNotFace({ score: 0.2, yaw: null, flagged: false }, cutoff)).toBe(true);
    });
});

describe('findJunkGroups', () => {
    const cutoff = 0.55;

    it('lists the groups where enough of the faces look like non-faces, the worst first, with every face of the group', () => {
        const known = facts([[1, { score: 0.2 }], [2, { score: 0.3 }], [3, {}], [4, { score: 0.1 }], [5, { score: 0.2 }], [6, { score: 0.3 }], [7, { score: 0.1 }], [8, {}]]);

        const groups = findJunkGroups([[1, 2, 3], [4, 5, 6, 7], [8]], known, cutoff, 0.6);

        expect(groups).toEqual([
            { faceIds: [4, 5, 6, 7], share: 1 },
            { faceIds: [1, 2, 3], share: 2 / 3 },
        ]);
    });

    it('puts the larger group first when the share is the same', () => {
        const known = facts([[1, { score: 0.1 }], [2, { score: 0.1 }], [3, { score: 0.1 }], [4, { score: 0.1 }], [5, { score: 0.1 }]]);

        const groups = findJunkGroups([[1, 2], [3, 4, 5]], known, cutoff, 0.8);

        expect(groups.map(g => g.faceIds)).toEqual([[3, 4, 5], [1, 2]]);
    });

    it('counts a share exactly at the line as junk', () => {
        const known = facts([[1, { score: 0.1 }], [2, {}], [3, { score: 0.1 }], [4, {}], [5, {}]]);

        expect(findJunkGroups([[1, 2], [3, 4, 5]], known, cutoff, 0.5).map(g => g.faceIds)).toEqual([[1, 2]]);
    });

    it('leaves out faces that are no longer there (assigned, ignored, removed) and groups with none left', () => {
        const known = facts([[1, { score: 0.1 }], [2, { score: 0.1 }]]);

        const groups = findJunkGroups([[1, 2, 99], [98, 99]], known, cutoff, 0.8);

        expect(groups).toEqual([{ faceIds: [1, 2], share: 1 }]);
    });

    it('does not count turned faces as junk, so a group of side views is not listed', () => {
        const known = facts([[1, { score: 0.1, yaw: 70 }], [2, { score: 0.1, yaw: -60 }]]);

        expect(findJunkGroups([[1, 2]], known, cutoff, 0.8)).toEqual([]);
    });
});
