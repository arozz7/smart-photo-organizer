import { describe, it, expect } from 'vitest';
import { describeJobState, isWorking } from '../../../../src/utils/jobWords';
import type { JobStatus } from '../../../../electron/core/services/backgroundWork/jobStatus';

const job = (over: Partial<JobStatus> = {}): JobStatus => ({
    id: 'captions', label: 'Photo descriptions and tags', state: 'running', detail: null, remaining: 5, lastProblem: null, setAside: null, controls: [], ...over,
});

describe('describeJobState', () => {
    it.each([
        ['running', 'busy', 'Running'],
        ['waiting-for-scan', 'warn', 'Waiting for the scan'],
        ['waiting-until-away', 'warn', 'Waiting until you are away'],
        ['off', 'warn', 'Off'],
        ['nothing-to-do', 'good', 'Nothing to do'],
    ] as const)('words %s as "%s"', (state, tone, words) => {
        expect(describeJobState(job({ state }))).toEqual({ tone, words });
    });

    it('says why a job cannot run, in the engine\'s words', () => {
        expect(describeJobState(job({ state: 'cannot-run', detail: 'The vision model is not installed' }))).toEqual({ tone: 'bad', words: 'Cannot run: The vision model is not installed' });
    });

    it('still says it cannot run when no reason is known', () => {
        expect(describeJobState(job({ state: 'cannot-run' })).words).toBe('Cannot run');
    });
});

describe('isWorking', () => {
    it('is true for a running job with work left, or with an unknown amount left', () => {
        expect(isWorking(job())).toBe(true);
        expect(isWorking(job({ remaining: null }))).toBe(true);
    });

    it('is false for anything that is waiting, off, unable or finished', () => {
        for (const state of ['waiting-for-scan', 'waiting-until-away', 'off', 'cannot-run', 'nothing-to-do'] as const) {
            expect(isWorking(job({ state }))).toBe(false);
        }
    });
});
