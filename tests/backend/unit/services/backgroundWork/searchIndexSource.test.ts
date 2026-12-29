import { describe, it, expect } from 'vitest';
import { photoSearchSource } from '../../../../../electron/core/services/backgroundWork/jobSources';

const read = (over: Partial<Parameters<typeof photoSearchSource>[0]> = {}) =>
    photoSearchSource({ remaining: () => 5, problem: () => null, isBusyWithScan: () => false, ...over }).read();

describe('photoSearchSource', () => {
    it('shows how many photos are left to index', () => {
        expect(read()).toMatchObject({ id: 'photo-search', enabled: true, remaining: 5, blocker: null, unableReason: null });
    });

    it('waits for a scan while there is something left', () => {
        expect(read({ isBusyWithScan: () => true }).blocker).toBe('scan');
        expect(read({ isBusyWithScan: () => true, remaining: () => 0 }).blocker).toBeNull();
    });

    it('says where to get the model when it is missing', () => {
        expect(read({ problem: () => 'no-model' }).unableReason).toMatch(/Manage Models/);
    });

    it('mentions a failed attempt', () => {
        expect(read({ problem: () => 'failed' }).lastProblem).toMatch(/trying again/);
    });
});
