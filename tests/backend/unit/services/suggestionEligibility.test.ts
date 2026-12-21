import { describe, it, expect } from 'vitest';
import { SUGGESTION_MAX_YAW, isSuggestible, suggestibleOnly, clusterMaySuggest } from '../../../../electron/core/services/suggestionEligibility';

describe('suggestionEligibility', () => {
    describe('isSuggestible', () => {
        it('accepts a face looking at the camera, either side, up to the limit', () => {
            expect(isSuggestible(0)).toBe(true);
            expect(isSuggestible(SUGGESTION_MAX_YAW)).toBe(true);
            expect(isSuggestible(-SUGGESTION_MAX_YAW)).toBe(true);
        });

        it('rejects a face turned further than the limit', () => {
            expect(isSuggestible(SUGGESTION_MAX_YAW + 1)).toBe(false);
            expect(isSuggestible(-90)).toBe(false);
        });

        it('rejects a face whose angle is unknown', () => {
            expect(isSuggestible(null)).toBe(false);
            expect(isSuggestible(undefined)).toBe(false);
        });
    });

    describe('suggestibleOnly', () => {
        it('keeps the ids whose face may be suggested, in order', () => {
            const yaw = new Map([[1, 10], [2, 80], [3, -30], [4, null]]);

            expect(suggestibleOnly([1, 2, 3, 4, 5], id => yaw.get(id))).toEqual([1, 3]);
        });
    });

    describe('clusterMaySuggest', () => {
        const yawOf = (turned: Set<number>) => (id: number) => (turned.has(id) ? 90 : 5);

        it('allows a group where most faces look at the camera', () => {
            expect(clusterMaySuggest([1, 2, 3, 4], yawOf(new Set([4])))).toBe(true);
        });

        it('refuses a group where half or more of the faces are turned away', () => {
            expect(clusterMaySuggest([1, 2, 3, 4], yawOf(new Set([3, 4])))).toBe(false);
            expect(clusterMaySuggest([1, 2], yawOf(new Set([1, 2])))).toBe(false);
        });

        it('refuses an empty group', () => {
            expect(clusterMaySuggest([], () => 0)).toBe(false);
        });
    });
});
