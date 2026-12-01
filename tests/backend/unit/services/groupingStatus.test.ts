import { describe, it, expect } from 'vitest';
import { describeGrouping, type GroupingFacts } from '../../../../electron/core/services/groupingStatus';

const facts = (changes: Partial<GroupingFacts> = {}): GroupingFacts => ({
    done: 400, remaining: 600, waitingFor: null, retryAt: 0, secondsPerFace: 0.05, now: 1_000_000, ...changes,
});

describe('describeGrouping', () => {
    it('counts the faces grouped in this run against those and the ones still waiting', () => {
        expect(describeGrouping(facts())).toEqual({
            state: 'running', active: true, offset: 400, total: 1000, remaining: 600,
            waitingFor: null, retryAt: null, secondsLeft: 30,
        });
    });

    it('raises the total, keeping what is done, when faces arrive during a run', () => {
        const status = describeGrouping(facts({ remaining: 900 }));

        expect([status.offset, status.total]).toEqual([400, 1300]);
    });

    it('has nothing to group when no face is waiting, whatever the last run counted', () => {
        expect(describeGrouping(facts({ remaining: 0, waitingFor: 'scan' }))).toEqual({
            state: 'idle', active: false, offset: 0, total: 0, remaining: 0,
            waitingFor: null, retryAt: null, secondsLeft: null,
        });
    });

    it.each(['scan', 'recheck'] as const)('waits while the %s has priority', waitingFor => {
        const status = describeGrouping(facts({ waitingFor }));

        expect(status).toMatchObject({ state: 'waiting', active: false, waitingFor, offset: 400, total: 1000, secondsLeft: null });
    });

    it('says when it tries again after a failure', () => {
        const status = describeGrouping(facts({ retryAt: 1_060_000 }));

        expect(status).toMatchObject({ state: 'retrying', active: false, retryAt: 1_060_000, secondsLeft: null });
    });

    it('is running again once the retry time has passed', () => {
        expect(describeGrouping(facts({ retryAt: 999_999 })).state).toBe('running');
    });

    it('gives no time left until the pace is known', () => {
        expect(describeGrouping(facts({ secondsPerFace: null })).secondsLeft).toBeNull();
    });
});
