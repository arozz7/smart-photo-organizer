import { describe, it, expect } from 'vitest';
import { groupingSource, policyJobSource } from '../../../../../electron/core/services/backgroundWork/jobSources';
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
