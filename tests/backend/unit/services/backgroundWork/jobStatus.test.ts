import { describe, it, expect } from 'vitest';
import { describeJob, jobStatusSchema, type JobFacts } from '../../../../../electron/core/services/backgroundWork/jobStatus';

const facts = (over: Partial<JobFacts> = {}): JobFacts => ({
    id: 'captions', label: 'Photo descriptions', enabled: true, remaining: 40, blocker: null, unableReason: null, lastProblem: null, setAside: null, controls: [], ...over,
});

describe('describeJob', () => {
    it('is running when work is left and nothing holds it back', () => {
        expect(describeJob(facts()).state).toBe('running');
    });

    it('is off when the user turned the job off, whatever is left', () => {
        expect(describeJob(facts({ enabled: false })).state).toBe('off');
    });

    it('has nothing to do when nothing is left', () => {
        expect(describeJob(facts({ remaining: 0 })).state).toBe('nothing-to-do');
    });

    it('waits for a scan or a re-check to finish', () => {
        expect(describeJob(facts({ blocker: 'scan' })).state).toBe('waiting-for-scan');
        expect(describeJob(facts({ blocker: 'recheck' })).state).toBe('waiting-for-scan');
    });

    it('waits until the user is away when that is the chosen mode', () => {
        expect(describeJob(facts({ blocker: 'away' })).state).toBe('waiting-until-away');
    });

    it('cannot run when the engine cannot do the work, and says why', () => {
        const status = describeJob(facts({ unableReason: 'The vision model is not installed' }));

        expect(status.state).toBe('cannot-run');
        expect(status.detail).toBe('The vision model is not installed');
    });

    it('prefers off over cannot-run, and cannot-run over a wait', () => {
        expect(describeJob(facts({ enabled: false, unableReason: 'x' })).state).toBe('off');
        expect(describeJob(facts({ unableReason: 'x', blocker: 'scan' })).state).toBe('cannot-run');
    });

    it('does not claim a count it does not have', () => {
        expect(describeJob(facts({ remaining: null })).remaining).toBeNull();
        expect(describeJob(facts({ remaining: null })).state).toBe('running');
    });

    it('keeps the last problem, the set-aside count and the controls', () => {
        const status = describeJob(facts({ lastProblem: 'Three checks failed', setAside: 3, controls: ['pause'] }));

        expect(status).toMatchObject({ lastProblem: 'Three checks failed', setAside: 3, controls: ['pause'] });
    });
});

describe('jobStatusSchema', () => {
    it('accepts what describeJob produces', () => {
        expect(jobStatusSchema.safeParse(describeJob(facts())).success).toBe(true);
    });

    it('rejects an unknown state and a negative count', () => {
        expect(jobStatusSchema.safeParse({ ...describeJob(facts()), state: 'sleeping' }).success).toBe(false);
        expect(jobStatusSchema.safeParse({ ...describeJob(facts()), remaining: -1 }).success).toBe(false);
    });
});
