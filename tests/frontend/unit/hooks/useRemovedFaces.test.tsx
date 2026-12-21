/**
 * @vitest-environment happy-dom
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { refreshUnassignedCount, addToast } = vi.hoisted(() => ({ refreshUnassignedCount: vi.fn(), addToast: vi.fn() }));
vi.mock('../../../../src/context/PeopleContext', () => ({ usePeople: () => ({ refreshUnassignedCount }) }));
vi.mock('../../../../src/context/ToastContext', () => ({ useToast: () => ({ addToast }) }));

import { useRemovedFaces, PAGE_SIZE } from '../../../../src/hooks/useRemovedFaces';

const invoke = vi.fn();
const calls = (channel: string) => invoke.mock.calls.filter(([name]) => name === channel);
const face = (faceId: number, source = 'user') => ({
    faceId, photoId: faceId * 10, box: { x: 1, y: 2, width: 3, height: 4 }, score: 0.4, source, removedAt: '2026-12-06T10:00:00Z',
    filePath: `p${faceId}.jpg`, previewPath: null, photoWidth: 100, photoHeight: 100,
});

/** A fake main process holding these removed faces; Restore deletes them. */
function mainProcess(initial: ReturnType<typeof face>[], restoreAnswer: unknown = null) {
    let removed = [...initial];
    invoke.mockImplementation(async (channel: string, payload?: { source?: string; offset?: number; limit?: number; ids?: number[] }) => {
        if (channel === 'removed:list') {
            const shown = removed.filter(f => payload!.source === 'all' || f.source === payload!.source);
            return {
                success: true,
                faces: shown.slice(payload!.offset, payload!.offset! + payload!.limit!),
                counts: { total: removed.length, user: removed.filter(f => f.source === 'user').length, background: removed.filter(f => f.source !== 'user').length },
            };
        }
        if (channel === 'removed:restore') {
            if (restoreAnswer) return restoreAnswer;
            removed = removed.filter(f => !payload!.ids!.includes(f.faceId));
            return { success: true, restored: payload!.ids!.length, photos: payload!.ids!.length };
        }
        return { success: false };
    });
}

beforeEach(() => {
    vi.clearAllMocks();
    (window as unknown as { ipcRenderer: { invoke: typeof invoke } }).ipcRenderer = { invoke };
});

describe('useRemovedFaces', () => {
    it('loads the removed faces and the counts when its tab is open, and nothing before', async () => {
        mainProcess([face(1), face(2, 'background_verification')]);
        const closed = renderHook(() => useRemovedFaces({ enabled: false }));
        await act(async () => undefined);
        expect(calls('removed:list')).toHaveLength(0);
        closed.unmount();

        const { result } = renderHook(() => useRemovedFaces({ enabled: true }));

        await waitFor(() => expect(result.current.tiles.map(t => t.faceId)).toEqual([1, 2]));
        expect(result.current.counts).toEqual({ total: 2, user: 1, background: 1 });
        expect(calls('removed:list')[0][1]).toEqual({ source: 'all', offset: 0, limit: PAGE_SIZE });
    });

    it('shows only the faces of one who removed them when the filter is changed', async () => {
        mainProcess([face(1), face(2, 'background_verification')]);
        const { result } = renderHook(() => useRemovedFaces({ enabled: true }));
        await waitFor(() => expect(result.current.tiles).toHaveLength(2));

        await act(async () => { result.current.setSource('background_verification'); });

        await waitFor(() => expect(result.current.tiles.map(t => t.faceId)).toEqual([2]));
    });

    it('restores the selected faces, takes them out of the list and refreshes Review Needed', async () => {
        mainProcess([face(1), face(2), face(3)]);
        const onReviewChanged = vi.fn();
        const { result } = renderHook(() => useRemovedFaces({ enabled: true, onReviewChanged }));
        await waitFor(() => expect(result.current.tiles).toHaveLength(3));
        act(() => { result.current.toggle(1); result.current.toggle(3); });

        await act(async () => { await result.current.restoreSelected(); });

        expect(calls('removed:restore')).toEqual([['removed:restore', { ids: [1, 3] }]]);
        expect(result.current.tiles.map(t => t.faceId)).toEqual([2]);
        expect(result.current.selectedIds.size).toBe(0);
        expect(result.current.counts?.total).toBe(1);
        expect(onReviewChanged).toHaveBeenCalled();
        expect(addToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'success' }));
    });

    it('restores at most 200 faces in a call', async () => {
        mainProcess(Array.from({ length: 450 }, (_, i) => face(i + 1)));
        const { result } = renderHook(() => useRemovedFaces({ enabled: true }));
        await waitFor(() => expect(result.current.tiles.length).toBeGreaterThan(0));
        await act(async () => { result.current.selectAllLoaded(); });
        const loaded = result.current.tiles.length;

        await act(async () => { await result.current.restoreSelected(); });

        expect(calls('removed:restore').map(([, payload]) => (payload as { ids: number[] }).ids.length)).toEqual(
            loaded > 200 ? [200, loaded - 200] : [loaded],
        );
    });

    it('keeps the list when the restore fails, and says so', async () => {
        mainProcess([face(1)], { success: false, error: 'db locked' });
        const { result } = renderHook(() => useRemovedFaces({ enabled: true }));
        await waitFor(() => expect(result.current.tiles).toHaveLength(1));
        act(() => result.current.toggle(1));

        await act(async () => { await result.current.restoreSelected(); });

        expect(result.current.tiles).toHaveLength(1);
        expect(addToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
    });

    it('does nothing without a selection', async () => {
        mainProcess([face(1)]);
        const { result } = renderHook(() => useRemovedFaces({ enabled: true }));
        await waitFor(() => expect(result.current.tiles).toHaveLength(1));

        await act(async () => { await result.current.restoreSelected(); });

        expect(calls('removed:restore')).toHaveLength(0);
    });
});
