import { describe, it, expect } from 'vitest';
import { groupingSource, policyJobSource, visibilitySource, type CheckStatus, rematchSource, backlogSource, periodicSource } from '../../../../../electron/core/services/backgroundWork/jobSources';
import type { RematchStatus } from '../../../../../electron/core/services/RematchService';
import { NOTHING_TO_GROUP, type GroupingStatus } from '../../../../../electron/core/services/groupingStatus';

describe('groupingSource', () => {
    const running: GroupingStatus = { ...NOTHING_TO_GROUP, state: 'running', active: true, offset: 10, total: 50, remaining: 40 };

    it('reports the faces left to group', () => {
        const facts = groupingSource(() => running).read();

        expect(facts).toMatchObject({ id: 'grouping', enabled: true, remaining: 40, blocker: null });
    });

    it('waits for a scan or a re-check when the grouping service says so', () => {
        expect(groupingSource(() => ({ ...running, state: 'waiting', active: false, waitingFor: 'scan' })).read()).toMatchObject({ blocker: 'scan' });
        expect(groupingSource(() => ({ ...running, state: 'waiting', active: false, waitingFor: 'recheck' })).read()).toMatchObject({ blocker: 'recheck' });
    });

    it('names a failed attempt that will be repeated', () => {
        const facts = groupingSource(() => ({ ...running, state: 'retrying', active: false, retryAt: 1 })).read();

        expect(facts.lastProblem).toMatch(/trying again/i);
    });

    it('has nothing left when nothing waits to be grouped', () => {
        expect(groupingSource(() => NOTHING_TO_GROUP).read().remaining).toBe(0);
    });
});

describe('policyJobSource', () => {
    const deps = (over: Partial<Parameters<typeof policyJobSource>[0]> = {}) => ({
        id: 'face-check', label: 'Face check',
        mode: () => 'away' as const,
        isHeldForAway: () => false,
        isBusyWithScan: () => false,
        remaining: () => 12,
        featureOn: () => true,
        ...over,
    });

    it('is enabled with its count when the user has it on and nothing holds it', () => {
        expect(policyJobSource(deps()).read()).toMatchObject({ enabled: true, remaining: 12, blocker: null, controls: ['mode'] });
    });

    it('is off when the mode is off, or when the feature itself is off', () => {
        expect(policyJobSource(deps({ mode: () => 'off' as const })).read().enabled).toBe(false);
        expect(policyJobSource(deps({ featureOn: () => false })).read().enabled).toBe(false);
    });

    it('waits for a scan before it waits for the user to be away', () => {
        const facts = policyJobSource(deps({ isBusyWithScan: () => true, isHeldForAway: () => true })).read();

        expect(facts.blocker).toBe('scan');
    });

    it('waits until the user is away when only that holds it', () => {
        expect(policyJobSource(deps({ isHeldForAway: () => true })).read().blocker).toBe('away');
    });

    it('does not count what it cannot count cheaply', () => {
        expect(policyJobSource(deps({ remaining: () => null })).read().remaining).toBeNull();
    });
});

describe('visibilitySource', () => {
    const status = (over: Partial<CheckStatus> = {}): CheckStatus => ({
        mode: 'away', awayMinutes: 5, state: 'scoring', candidates: 100, scored: 40, failed: 10, remaining: 50, lastError: null, ...over,
    });
    const read = (over: Partial<CheckStatus> = {}) => visibilitySource('picture-check', 'Picture check', () => status(over)).read();

    it('reports the faces left to score, with the controls the check already has', () => {
        expect(read()).toMatchObject({ id: 'picture-check', enabled: true, remaining: 50, blocker: null, controls: ['mode', 'run-now'] });
    });

    it('is off when the mode is off', () => {
        expect(read({ state: 'off' }).enabled).toBe(false);
    });

    it('does not claim a count it does not have yet', () => {
        expect(read({ remaining: null }).remaining).toBeNull();
    });

    it('has nothing left when it is done', () => {
        expect(read({ state: 'done', remaining: 0 }).remaining).toBe(0);
    });

    it('waits for a scan, or for the user to be away', () => {
        expect(read({ state: 'waiting-busy' }).blocker).toBe('scan');
        expect(read({ state: 'waiting-away' }).blocker).toBe('away');
    });

    it('cannot run while it backs off after an error, and says what the error was', () => {
        expect(read({ state: 'error', lastError: 'The vision model did not answer' }).unableReason).toBe('The vision model did not answer');
        expect(read({ state: 'error', lastError: null }).unableReason).toMatch(/trying again/i);
    });

    it('keeps the last error as the last problem even when it works again', () => {
        expect(read({ lastError: 'Two faces could not be scored' }).lastProblem).toBe('Two faces could not be scored');
    });
});

describe('rematchSource', () => {
    const read = (over: Partial<RematchStatus> = {}) => rematchSource(() => ({ running: false, autoEnabled: true, checked: 0, total: 0, ...over })).read();

    it('counts the faces left while it runs', () => {
        expect(read({ running: true, checked: 30, total: 100 })).toMatchObject({ remaining: 70, enabled: true });
    });

    it('has nothing to do when no run is in progress', () => {
        expect(read().remaining).toBe(0);
    });

    it('never reports less than nothing left', () => {
        expect(read({ running: true, checked: 120, total: 100 }).remaining).toBe(0);
    });
});

describe('backlogSource', () => {
    const deps = (over: Partial<Parameters<typeof backlogSource>[0]> = {}) => ({ id: 'file-identity', label: 'File details', remaining: () => 800, isBusyWithScan: () => false, ...over });

    it('reports what is left and always has the job on', () => {
        expect(backlogSource(deps()).read()).toMatchObject({ enabled: true, remaining: 800, blocker: null, controls: [] });
    });

    it('waits for a scan while work is left, and not when nothing is', () => {
        expect(backlogSource(deps({ isBusyWithScan: () => true })).read().blocker).toBe('scan');
        expect(backlogSource(deps({ isBusyWithScan: () => true, remaining: () => 0 })).read().blocker).toBeNull();
    });
});

describe('periodicSource', () => {
    const deps = (over: Partial<Parameters<typeof periodicSource>[0]> = {}) => ({
        id: 'duplicates', label: 'Duplicate check', isWorking: () => true, problem: () => null, isBusyWithScan: () => false, ...over,
    });

    it('is running, with no count, while a pass is in progress', () => {
        expect(periodicSource(deps()).read()).toMatchObject({ enabled: true, remaining: null, blocker: null });
    });

    it('has nothing to do between passes', () => {
        expect(periodicSource(deps({ isWorking: () => false })).read().remaining).toBe(0);
    });

    it('waits for a scan while it has work', () => {
        expect(periodicSource(deps({ isBusyWithScan: () => true })).read().blocker).toBe('scan');
    });

    it('shows the problem a failed pass left', () => {
        expect(periodicSource(deps({ problem: () => 'The check did not finish; trying again later' })).read().lastProblem).toBe('The check did not finish; trying again later');
    });
});
