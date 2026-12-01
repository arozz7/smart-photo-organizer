/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useScanStatistics, STATISTICS_REFRESH_MS } from '../../../../src/hooks/useScanStatistics';

const invoke = vi.fn();
const ANSWER = {
    success: true,
    history: [{ id: 1, photo_id: 1, file_path: 'a.jpg', status: 'success', scan_ms: 10, tag_ms: 0, timestamp: 1 }],
    stats: { total_scans: 1, face_scans: 0, total_processing_time: 10, total_faces: 0, last_hour_scans: 1 },
};
const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
let hidden: boolean;

describe('useScanStatistics', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        hidden = false;
        vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
        invoke.mockReset();
        invoke.mockResolvedValue(ANSWER);
        (window as unknown as { ipcRenderer: unknown }).ipcRenderer = { invoke };
    });
    afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

    it('reads the library once when the page opens, then on a steady interval', async () => {
        const { result } = renderHook(() => useScanStatistics());
        await tick(0);
        expect(result.current.history).toEqual(ANSWER.history);
        expect(result.current.stats).toEqual(ANSWER.stats);
        expect(invoke).toHaveBeenCalledWith('db:getMetricsHistory', 50);
        expect(invoke).toHaveBeenCalledTimes(1);

        await tick(STATISTICS_REFRESH_MS);

        expect(invoke).toHaveBeenCalledTimes(2);
    });

    it('does not read while the window is hidden', async () => {
        renderHook(() => useScanStatistics());
        await tick(0);
        hidden = true;

        await tick(STATISTICS_REFRESH_MS * 3);

        expect(invoke).toHaveBeenCalledTimes(1);
    });

    it('stops when the page is closed', async () => {
        const { unmount } = renderHook(() => useScanStatistics());
        await tick(0);

        unmount();
        await tick(STATISTICS_REFRESH_MS * 3);

        expect(invoke).toHaveBeenCalledTimes(1);
    });

    it('keeps what it had when a read fails', async () => {
        const { result } = renderHook(() => useScanStatistics());
        await tick(0);
        invoke.mockRejectedValue(new Error('db locked'));

        await tick(STATISTICS_REFRESH_MS);

        expect(result.current.history).toEqual(ANSWER.history);
    });
});
