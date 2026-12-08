import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BackgroundFaceIgnoreService, type BackgroundFaceIgnoreDeps } from '../../../../electron/core/services/BackgroundFaceIgnoreService';

vi.mock('../../../../electron/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

/** Fake collaborators: `likely` is what the background check finds; `ignored` collects what the service asked to ignore. */
function setup(overrides: Partial<BackgroundFaceIgnoreDeps> = {}) {
    const state = { enabled: true, busy: false, shutdown: false, likely: [1, 2, 3], now: 0 };
    const ignored: number[][] = [];
    const deps: BackgroundFaceIgnoreDeps = {
        isEnabled: () => state.enabled,
        isBusy: () => state.busy,
        isShutdownRequested: () => state.shutdown,
        findLikelyBackgroundIds: vi.fn(async () => state.likely),
        ignoreUnnamed: ids => { ignored.push(ids); return ids.length; },
        ...overrides,
    };
    return { state, ignored, deps, service: new BackgroundFaceIgnoreService(deps, () => state.now) };
}

describe('BackgroundFaceIgnoreService', () => {
    beforeEach(() => vi.clearAllMocks());

    it('does nothing while the setting is off, however many scans run', async () => {
        const { state, ignored, deps, service } = setup();
        state.enabled = false;

        await service.checkOnce();
        state.busy = true; await service.checkOnce();
        state.busy = false; await service.checkOnce();

        expect(deps.findLikelyBackgroundIds).not.toHaveBeenCalled();
        expect(ignored).toEqual([]);
    });

    it('ignores the faces the check marks when the setting is turned on, once', async () => {
        const { ignored, deps, service } = setup();

        await service.checkOnce();
        await service.checkOnce();

        expect(ignored).toEqual([[1, 2, 3]]);
        expect(deps.findLikelyBackgroundIds).toHaveBeenCalledTimes(1);
    });

    it('waits while a scan runs and runs one pass after it, not before and not again', async () => {
        const { state, ignored, deps, service } = setup();
        await service.checkOnce(); // first pass after turning it on
        ignored.length = 0;

        state.busy = true; await service.checkOnce();
        expect(deps.findLikelyBackgroundIds).toHaveBeenCalledTimes(1);
        state.busy = false; await service.checkOnce();
        await service.checkOnce();

        expect(deps.findLikelyBackgroundIds).toHaveBeenCalledTimes(2);
        expect(ignored).toEqual([[1, 2, 3]]);
    });

    it('works through a long list in batches and stops when a scan starts, finishing after it', async () => {
        const { state, ignored, deps, service } = setup();
        state.likely = Array.from({ length: 1200 }, (_, i) => i + 1);
        (deps.ignoreUnnamed as unknown) = (ids: number[]) => { ignored.push(ids); state.busy = ignored.length === 1; return ids.length; };

        await service.checkOnce();
        expect(ignored.map(batch => batch.length)).toEqual([500]); // the scan started after the first batch

        state.busy = false;
        await service.checkOnce();
        expect(ignored.map(batch => batch.length)).toEqual([500, 500, 500, 200]); // the next pass lists the faces again (a real check no longer returns the ones already ignored)
    });

    it('stops when the setting is turned off in the middle of a pass', async () => {
        const { state, ignored, deps, service } = setup();
        state.likely = Array.from({ length: 1200 }, (_, i) => i + 1);
        (deps.ignoreUnnamed as unknown) = (ids: number[]) => { ignored.push(ids); state.enabled = false; return ids.length; };

        await service.checkOnce();

        expect(ignored).toHaveLength(1);
    });

    it('does not run during shutdown', async () => {
        const { state, deps, service } = setup();
        state.shutdown = true;

        await service.checkOnce();

        expect(deps.findLikelyBackgroundIds).not.toHaveBeenCalled();
    });

    it('waits ten minutes before trying again when the check fails, and ignores nothing', async () => {
        const find = vi.fn().mockRejectedValueOnce(new Error('engine not ready')).mockResolvedValue([7]);
        const { state, ignored, service } = setup({ findLikelyBackgroundIds: find });

        await service.checkOnce();
        state.now = 5 * 60_000; await service.checkOnce();
        expect(find).toHaveBeenCalledTimes(1);
        state.now = 11 * 60_000; await service.checkOnce();

        expect(find).toHaveBeenCalledTimes(2);
        expect(ignored).toEqual([[7]]);
    });
});
