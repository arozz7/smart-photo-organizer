/**
 * @vitest-environment happy-dom
 */
import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useBackgroundWork } from '../../../../src/hooks/useBackgroundWork';

const job = { id: 'captions', label: 'Photo descriptions', state: 'running', detail: null, remaining: 5, lastProblem: null, setAside: null, controls: [] };
const invoke = vi.fn();

describe('useBackgroundWork', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        invoke.mockReset().mockResolvedValue([job]);
        (window as unknown as { ipcRenderer: unknown }).ipcRenderer = { invoke };
    });
    afterEach(() => vi.useRealTimers());

    it('asks at once and returns the jobs', async () => {
        const { result } = renderHook(() => useBackgroundWork(5000));
        await act(async () => { await vi.advanceTimersByTimeAsync(0); });

        expect(invoke).toHaveBeenCalledWith('background:getWork');
        expect(result.current).toEqual([job]);
    });

    it('asks again every interval, and stops when the page is left', async () => {
        const { unmount } = renderHook(() => useBackgroundWork(5000));
        await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
        expect(invoke).toHaveBeenCalledTimes(3);

        unmount();
        await vi.advanceTimersByTimeAsync(20_000);

        expect(invoke).toHaveBeenCalledTimes(3);
    });

    it('keeps the last answer when a request fails', async () => {
        const { result } = renderHook(() => useBackgroundWork(5000));
        await act(async () => { await vi.advanceTimersByTimeAsync(0); });
        invoke.mockRejectedValue(new Error('closed'));

        await act(async () => { await vi.advanceTimersByTimeAsync(5000); });

        expect(result.current).toEqual([job]);
    });

    it('ignores an answer that is not a list', async () => {
        invoke.mockResolvedValue(undefined);
        const { result } = renderHook(() => useBackgroundWork(5000));

        await act(async () => { await vi.advanceTimersByTimeAsync(0); });

        expect(result.current).toEqual([]);
    });

    it('does not ask while it is switched off', async () => {
        renderHook(() => useBackgroundWork(5000, false));
        await vi.advanceTimersByTimeAsync(20_000);

        expect(invoke).not.toHaveBeenCalled();
    });

    it('does not re-render when the answer has not changed', async () => {
        let renders = 0;
        renderHook(() => { renders++; return useBackgroundWork(5000); });
        await act(async () => { await vi.advanceTimersByTimeAsync(0); });
        const before = renders;

        invoke.mockResolvedValue([{ ...job }]);
        await act(async () => { await vi.advanceTimersByTimeAsync(5000); });

        expect(renders).toBe(before);
    });
});
