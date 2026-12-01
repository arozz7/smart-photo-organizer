import { describe, it, expect } from 'vitest';
import { applyRetry, decideRetry, newRetryState } from '../../../../src/utils/scanRetry';

const queue = [{ id: 1 }, { id: 2 }, { id: 3 }];
const ids = (items: { id: number }[]) => items.map(item => item.id);

describe('the scan queue after an analysis that was not saved', () => {
    it('keeps the photo first in line and pauses when the app is closing or the engine stopped', () => {
        expect(decideRetry(1, 'pause', newRetryState())).toEqual({ move: 'stay', pause: true });
    });

    it('moves a photo that timed out to the back, and pauses after three timeouts in a row', () => {
        const state = newRetryState();

        const decisions = [1, 2, 3, 4].map(id => decideRetry(id, 'later', state));

        expect(decisions.map(d => d.move)).toEqual(['toBack', 'toBack', 'toBack', 'toBack']);
        expect(decisions.map(d => d.pause)).toEqual([false, false, true, false]);
    });

    it('sets a photo aside once its result could not be saved three times', () => {
        const state = newRetryState();

        const moves = [1, 1, 1, 1].map(id => decideRetry(id, 'failed', state).move);

        expect(moves).toEqual(['toBack', 'toBack', 'remove', 'toBack']);
    });

    it.each([
        ['stay', [1, 2, 3]],
        ['toBack', [2, 3, 1]],
        ['remove', [2, 3]],
    ] as const)('%s: rearranges the queue', (move, expected) => {
        expect(ids(applyRetry(queue, 1, move))).toEqual(expected);
    });

    it('leaves the queue alone when the photo is no longer first', () => {
        expect(applyRetry(queue, 2, 'remove')).toBe(queue);
        expect(applyRetry([], 2, 'toBack')).toEqual([]);
    });
});
