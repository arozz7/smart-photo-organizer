/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { usePendingVerifications } from '../../../../src/hooks/usePendingVerifications';

const invoke = vi.fn();

describe('usePendingVerifications', () => {
    beforeEach(() => {
        invoke.mockReset();
        invoke.mockResolvedValue({ success: true, pending: 7, isRunning: false });
        (window as unknown as { ipcRenderer: unknown }).ipcRenderer = { invoke };
    });

    it('asks the face check how many faces are waiting', async () => {
        const { result } = renderHook(() => usePendingVerifications(true));

        await waitFor(() => expect(result.current.pending).toBe(7));
        expect(invoke).toHaveBeenCalledWith('face:getVerificationStatus');
    });

    it('asks nothing while the screen is closed', () => {
        renderHook(() => usePendingVerifications(false));

        expect(invoke).not.toHaveBeenCalled();
    });

    it('reads the number again on request', async () => {
        const { result } = renderHook(() => usePendingVerifications(true));
        await waitFor(() => expect(result.current.pending).toBe(7));
        invoke.mockResolvedValue({ success: true, pending: 9, isRunning: true });

        await act(async () => { await result.current.refresh(); });

        expect(result.current.pending).toBe(9);
    });

    it('keeps the last number when it cannot be read', async () => {
        const { result } = renderHook(() => usePendingVerifications(true));
        await waitFor(() => expect(result.current.pending).toBe(7));
        invoke.mockResolvedValue({ success: false, error: 'db locked' });

        await act(async () => { await result.current.refresh(); });

        expect(result.current.pending).toBe(7);
    });
});
