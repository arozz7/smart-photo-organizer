import { describe, it, expect } from 'vitest';
import { RecentPace } from '../../../../electron/core/services/recentPace';

/** Records one batch at each of the given seconds. */
function paceOf(seconds: number[], items = 50): RecentPace {
    const pace = new RecentPace();
    seconds.forEach(second => pace.record(items, second * 1000));
    return pace;
}

describe('RecentPace', () => {
    it('is unknown until there are a few gaps to go by', () => {
        expect(paceOf([0, 2, 4]).secondsPerItem()).toBeNull();
    });

    it('divides the time between batches by what they handled', () => {
        expect(paceOf([0, 2, 4, 6]).secondsPerItem()).toBeCloseTo(0.04);
    });

    it('leaves out a break, which says nothing about speed', () => {
        expect(paceOf([0, 2, 4, 600, 602]).secondsPerItem()).toBeCloseTo(0.04);
    });

    it('follows the latest batches when the speed changes', () => {
        const slowThenFast = [0, 10, 20, 30, ...Array.from({ length: 25 }, (_, i) => 31 + i)];

        expect(paceOf(slowThenFast).secondsPerItem()).toBeCloseTo(0.02);
    });

    it('forgets everything when cleared', () => {
        const pace = paceOf([0, 2, 4, 6]);

        pace.clear();

        expect(pace.secondsPerItem()).toBeNull();
    });
});
