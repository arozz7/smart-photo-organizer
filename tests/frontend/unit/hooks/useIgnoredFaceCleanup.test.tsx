/**
 * @vitest-environment happy-dom
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useIgnoredFaceCleanup, POLL_MS } from '../../../../src/hooks/useIgnoredFaceCleanup';

const invoke = vi.fn();
const calls = (channel: string) => invoke.mock.calls.filter(([name]) => name === channel);
const status = (extra: Record<string, unknown> = {}) => ({ state: 'idle', total: 0, removed: 0, refused: 0, ...extra });

function mainProcess(statuses: unknown[], extra: Record<string, unknown> = {}) {
    let next = 0;
    invoke.mockImplementation(async (channel: string) => {
        switch (channel) {
            case 'cleanup:preview': return { success: true, counts: { user: 28976, background: 18908 } };
            case 'cleanup:status': return { success: true, status: statuses[Math.min(next++, statuses.length - 1)] };
            case 'cleanup:start': return extra['cleanup:start'] ?? { success: true };
            case 'cleanup:stop': return { success: true };
            default: return { success: false };
        }
    });
}

beforeEach(() => {
    vi.clearAllMocks();
    (window as unknown as { ipcRenderer: { invoke: typeof invoke } }).ipcRenderer = { invoke };
});
afterEach(() => vi.useRealTimers());

describe('useIgnoredFaceCleanup', () => {
    it('shows how many ignored faces each source holds, both chosen at first', async () => {
        mainProcess([status()]);

        const { result } = renderHook(() => useIgnoredFaceCleanup());

        await waitFor(() => expect(result.current.counts).toEqual({ user: 28976, background: 18908 }));
        expect(result.current.chosen).toEqual({ user: true, background: true });
        expect(result.current.chosenTotal).toBe(47884);
    });

    it('counts only the sources that are ticked', async () => {
        mainProcess([status()]);
        const { result } = renderHook(() => useIgnoredFaceCleanup());
        await waitFor(() => expect(result.current.counts).not.toBeNull());

        act(() => result.current.toggle('user'));

        expect(result.current.chosenTotal).toBe(18908);
    });

    it('starts the run with the ticked sources only', async () => {
        mainProcess([status(), status({ state: 'removing', total: 18908, removed: 1000 })]);
        const { result } = renderHook(() => useIgnoredFaceCleanup());
        await waitFor(() => expect(result.current.counts).not.toBeNull());
        act(() => result.current.toggle('user'));

        await act(async () => { await result.current.start(); });

        expect(calls('cleanup:start')).toEqual([['cleanup:start', { sources: ['background_verification'] }]]);
    });

    it('does not start without a ticked source', async () => {
        mainProcess([status()]);
        const { result } = renderHook(() => useIgnoredFaceCleanup());
        await waitFor(() => expect(result.current.counts).not.toBeNull());
        act(() => { result.current.toggle('user'); result.current.toggle('background'); });

        await act(async () => { await result.current.start(); });

        expect(calls('cleanup:start')).toHaveLength(0);
    });

    it('follows the progress while the run is going and shows the counts again when it is done', async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        mainProcess([status(), status({ state: 'removing', total: 100, removed: 10 }), status({ state: 'removing', total: 100, removed: 40 }), status({ state: 'done', total: 100, removed: 100 })]);
        const { result } = renderHook(() => useIgnoredFaceCleanup());
        await vi.waitFor(() => expect(result.current.counts).not.toBeNull());

        await act(async () => { await result.current.start(); });
        await act(async () => { await vi.advanceTimersByTimeAsync(POLL_MS); });
        expect(result.current.status).toMatchObject({ state: 'removing', removed: 40 });
        expect(result.current.running).toBe(true);

        await act(async () => { await vi.advanceTimersByTimeAsync(POLL_MS); });
        expect(result.current.status).toMatchObject({ state: 'done', removed: 100 });
        expect(result.current.running).toBe(false);
        expect(calls('cleanup:preview').length).toBeGreaterThanOrEqual(2);
    });

    it('says why the run could not start', async () => {
        mainProcess([status()], { 'cleanup:start': { success: false, error: 'The re-check of ignored faces is running' } });
        const { result } = renderHook(() => useIgnoredFaceCleanup());
        await waitFor(() => expect(result.current.counts).not.toBeNull());

        await act(async () => { await result.current.start(); });

        expect(result.current.error).toBe('The re-check of ignored faces is running');
        expect(result.current.running).toBe(false);
    });

    it('stops the run when asked', async () => {
        mainProcess([status({ state: 'removing', total: 10, removed: 1 })]);
        const { result } = renderHook(() => useIgnoredFaceCleanup());
        await waitFor(() => expect(result.current.running).toBe(true));

        await act(async () => { await result.current.stop(); });

        expect(calls('cleanup:stop')).toHaveLength(1);
    });

    it('picks up a run that is already going when the page opens', async () => {
        mainProcess([status({ state: 'removing', total: 10, removed: 1 })]);

        const { result } = renderHook(() => useIgnoredFaceCleanup());

        await waitFor(() => expect(result.current.running).toBe(true));
    });
});
