/**
 * @vitest-environment happy-dom
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { refreshUnassignedCount, addToast } = vi.hoisted(() => ({ refreshUnassignedCount: vi.fn(), addToast: vi.fn() }));
vi.mock('../../../../src/context/PeopleContext', () => ({ usePeople: () => ({ refreshUnassignedCount }) }));
vi.mock('../../../../src/context/ToastContext', () => ({ useToast: () => ({ addToast }) }));

import { useJunkGroups } from '../../../../src/hooks/useJunkGroups';

const invoke = vi.fn();
const calls = (channel: string) => invoke.mock.calls.filter(([name]) => name === channel);

/** A fake main process listing these groups (all their faces) for any share. */
function mainProcess(groups: { faceIds: number[]; share: number }[], extra: Record<string, unknown> = {}) {
    invoke.mockImplementation(async (channel: string, payload?: { minShare?: number }) => {
        if (channel in extra) return extra[channel];
        if (channel === 'junk:list') return { success: true, ready: true, groups, faces: groups.reduce((n, g) => n + g.faceIds.length, 0), cutoff: 0.55, minShare: payload?.minShare ?? 0.8 };
        if (channel === 'db:ignoreFaces') return { success: true };
        if (channel === 'faces:remove') return { success: true, removed: (payload as unknown as { ids: number[] }).ids.length, refused: 0 };
        return { success: false };
    });
}

beforeEach(() => {
    vi.clearAllMocks();
    (window as unknown as { ipcRenderer: { invoke: typeof invoke } }).ipcRenderer = { invoke };
});

const GROUPS = [{ faceIds: [1, 2], share: 1 }, { faceIds: [3, 4, 5], share: 0.8 }];

describe('useJunkGroups', () => {
    it('lists the groups with the share of 80 percent when its reason is open, and asks for nothing before', async () => {
        mainProcess(GROUPS);
        const closed = renderHook(() => useJunkGroups({ enabled: false }));
        await act(async () => undefined);
        expect(calls('junk:list')).toHaveLength(0);
        expect(closed.result.current.ready).toBeNull();

        const { result } = renderHook(() => useJunkGroups({ enabled: true }));
        await waitFor(() => expect(result.current.ready).toBe(true));

        await act(async () => undefined);
        expect(calls('junk:list')).toHaveLength(1); // it must not ask again and again
        expect(calls('junk:list')[0][1]).toEqual({ minShare: 0.8 });
        expect(result.current.groups).toEqual(GROUPS);
        expect(result.current.faceCount).toBe(5);
    });

    it('says the groups are not made yet when Review Needed has not grouped the faces', async () => {
        invoke.mockResolvedValue({ success: true, ready: false, groups: [], faces: 0, cutoff: 0.55, minShare: 0.8 });
        const { result } = renderHook(() => useJunkGroups({ enabled: true }));

        await waitFor(() => expect(result.current.ready).toBe(false));
    });

    it('lists again for the new share when the owner changes it', async () => {
        mainProcess(GROUPS);
        const { result } = renderHook(() => useJunkGroups({ enabled: true }));
        await waitFor(() => expect(result.current.ready).toBe(true));

        act(() => result.current.setMinShare(0.5));

        await waitFor(() => expect(calls('junk:list').at(-1)![1]).toEqual({ minShare: 0.5 }));
        expect(result.current.minShare).toBe(0.5);
    });

    it('ignores faces, takes them out of the groups and out of the selection, and lets Review Needed know', async () => {
        mainProcess(GROUPS);
        const onReviewChanged = vi.fn();
        const { result } = renderHook(() => useJunkGroups({ enabled: true, onReviewChanged }));
        await waitFor(() => expect(result.current.ready).toBe(true));
        act(() => result.current.controller.toggleGroup([1, 2]));

        await act(async () => { await result.current.ignoreFaces([1, 2]); });

        expect(calls('db:ignoreFaces')[0][1]).toEqual([1, 2]);
        expect(result.current.groups).toEqual([GROUPS[1]]);
        expect(result.current.controller.selectedFaceIds.size).toBe(0);
        expect(onReviewChanged).toHaveBeenCalled();
        expect(refreshUnassignedCount).toHaveBeenCalled();
        expect(addToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'success', description: expect.stringContaining('Set aside') }));
    });

    it('removes faces for good, keeps the rest of a group that is only partly removed, and says how many', async () => {
        mainProcess(GROUPS);
        const { result } = renderHook(() => useJunkGroups({ enabled: true }));
        await waitFor(() => expect(result.current.ready).toBe(true));

        await act(async () => { await result.current.removeFaces([3, 4]); });

        expect(calls('faces:remove')[0][1]).toEqual({ ids: [3, 4] });
        expect(result.current.groups[1].faceIds).toEqual([5]);
        expect(result.current.faceCount).toBe(3);
        expect(addToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'success', description: expect.stringContaining('Removed 2 faces') }));
    });

    it('changes nothing and says so when removing fails', async () => {
        mainProcess(GROUPS, { 'faces:remove': { success: false, error: 'disk full' } });
        const { result } = renderHook(() => useJunkGroups({ enabled: true }));
        await waitFor(() => expect(result.current.ready).toBe(true));

        await act(async () => { await result.current.removeFaces([1, 2]); });

        expect(result.current.groups).toEqual(GROUPS);
        expect(addToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'error', description: expect.stringContaining('disk full') }));
    });

    it('changes nothing and says so when ignoring fails', async () => {
        mainProcess(GROUPS, { 'db:ignoreFaces': { success: false, error: 'busy' } });
        const { result } = renderHook(() => useJunkGroups({ enabled: true }));
        await waitFor(() => expect(result.current.ready).toBe(true));

        await act(async () => { await result.current.ignoreFaces([1, 2]); });

        expect(result.current.groups).toEqual(GROUPS);
        expect(addToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
    });
});
