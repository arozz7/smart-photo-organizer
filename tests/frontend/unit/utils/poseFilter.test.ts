import { describe, it, expect } from 'vitest';
import { filterGroupsByPose, matchesPose } from '../../../../src/utils/poseFilter';

const yaws: Record<number, number | null> = { 1: 0, 2: 25, 3: 40, 4: 46, 5: -80, 6: null };
const yawOf = (id: number) => yaws[id];
const groups = [{ faces: [1, 2, 3] }, { faces: [4, 5] }, { faces: [6, 4] }];

describe('matchesPose', () => {
    it('keeps up to 30 degrees as frontal, over 45 as profile, and unknown as frontal', () => {
        expect([0, 30, 31, -30].map(yaw => matchesPose(yaw, 'frontal'))).toEqual([true, true, false, true]);
        expect([45, 46, -80].map(yaw => matchesPose(yaw, 'profile'))).toEqual([false, true, true]);
        expect(matchesPose(null, 'frontal')).toBe(true);
        expect(matchesPose(undefined, 'profile')).toBe(false);
        expect(matchesPose(40, 'all')).toBe(true);
    });
});

describe('filterGroupsByPose', () => {
    it('keeps every group untouched under All Poses, with its position and size', () => {
        const shown = filterGroupsByPose(groups, yawOf, 'all');

        expect(shown.map(group => group.faces)).toEqual([[1, 2, 3], [4, 5], [6, 4]]);
        expect(shown.map(group => group.originalIndex)).toEqual([0, 1, 2]);
        expect(shown.map(group => group.size)).toEqual([3, 2, 2]);
    });

    it('narrows each group to its frontal faces and drops a group with none, keeping the original position', () => {
        const shown = filterGroupsByPose(groups, yawOf, 'frontal');

        expect(shown.map(group => group.faces)).toEqual([[1, 2], [6]]);
        expect(shown.map(group => group.originalIndex)).toEqual([0, 2]);
        expect(shown.map(group => group.size)).toEqual([3, 2]);
        expect(shown.map(group => group.allFaces)).toEqual([[1, 2, 3], [6, 4]]);
    });

    it('narrows each group to its profile faces', () => {
        const shown = filterGroupsByPose(groups, yawOf, 'profile');

        expect(shown.map(group => group.faces)).toEqual([[4, 5], [4]]);
        expect(shown.map(group => group.originalIndex)).toEqual([1, 2]);
    });

    it('keeps the other fields of a group, such as its suggestion', () => {
        const [shown] = filterGroupsByPose([{ faces: [1], suggestion: { personName: 'Ann' } }], yawOf, 'frontal');

        expect(shown.suggestion).toEqual({ personName: 'Ann' });
    });
});
