import { describe, it, expect } from 'vitest';
import { secondsPerPhoto, secondsLeft, formatDuration } from '../../../../src/utils/queueEstimate';

/** Scan records newest first, the given number of seconds apart. */
function records(...gaps: number[]) {
    let at = 10_000_000;
    return [{ timestamp: at }, ...gaps.map(gap => ({ timestamp: (at -= gap * 1000) }))];
}

describe('secondsPerPhoto', () => {
    it('is the typical time from one scanned photo to the next', () => {
        expect(secondsPerPhoto(records(2, 2, 3, 2, 9))).toBe(2);
    });

    it('averages the two middle times of an even number', () => {
        expect(secondsPerPhoto(records(1, 2, 3, 4))).toBe(2.5);
    });

    it('leaves out breaks: the app closed or the queue paused', () => {
        expect(secondsPerPhoto(records(4, 3600, 4, 86_400, 4))).toBe(4);
    });

    it('says nothing until there are a few times to go by', () => {
        expect(secondsPerPhoto(records(2, 2))).toBeNull();
        expect(secondsPerPhoto([])).toBeNull();
    });
});

describe('secondsLeft', () => {
    const plan = { perPhoto: 2, batchSize: 0, cooldownSeconds: 60 };

    it('is the photos left times the time each takes', () => {
        expect(secondsLeft(100, plan)).toBe(200);
    });

    it('adds the breaks between batches', () => {
        expect(secondsLeft(100, { ...plan, batchSize: 40 })).toBe(200 + 2 * 60);
        expect(secondsLeft(80, { ...plan, batchSize: 40 })).toBe(160 + 60);
        expect(secondsLeft(0, { ...plan, batchSize: 40 })).toBe(0);
    });
});

describe('formatDuration', () => {
    it.each([
        [20, 'less than a minute'],
        [300, '5 min'],
        [3600, '1 h'],
        [11_400, '3 h 10 min'],
        [187_200, '2 d 4 h'],
    ])('writes %i seconds as %s', (seconds, text) => {
        expect(formatDuration(seconds)).toBe(text);
    });
});
