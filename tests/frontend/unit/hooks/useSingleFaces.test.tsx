/**
 * @vitest-environment happy-dom
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { loadFaces, loadPeople, refreshUnassignedCount, addToast, showConfirm, fetchFacesByIds } = vi.hoisted(() => ({ loadFaces: vi.fn(), loadPeople: vi.fn(), refreshUnassignedCount: vi.fn(), addToast: vi.fn(), showConfirm: vi.fn(), fetchFacesByIds: vi.fn() }));
vi.mock('../../../../src/context/PeopleContext', () => ({ usePeople: () => ({ loadFaces, loadPeople, refreshUnassignedCount, fetchFacesByIds }) }));
vi.mock('../../../../src/context/ToastContext', () => ({ useToast: () => ({ addToast }) }));
vi.mock('../../../../src/context/AlertContext', () => ({ useAlert: () => ({ showConfirm }) }));

import { useSingleFaces } from '../../../../src/hooks/useSingleFaces';

const invoke = vi.fn();
const calls = (channel: string) => invoke.mock.calls.filter(([name]) => name === channel);
const box = { x: 0, y: 0, width: 10, height: 10 };
const candidate = (faceId: number) => ({ faceId, photoCount: 1, clusterSize: 1, nearestPersonDistance: 0.9, nearestPersonName: null, box, photo_id: faceId * 10, file_path: `p${faceId}.jpg`, preview_cache_path: null, photo_width: 100, photo_height: 100 });
const row = (id: number) => ({ id, photo_id: id * 10, person_id: null, box, file_path: `p${id}.jpg`, width: 100, height: 100 });

/** Faces 1 and 2 are likely background; 2, 3 and 4 have no group. */
beforeEach(() => {
    vi.clearAllMocks();
    fetchFacesByIds.mockImplementation(async (ids: number[]) => ids.map(row));
    invoke.mockImplementation(async (channel: string) => {
        if (channel === 'db:detectBackgroundFaces') return { success: true, candidates: [candidate(1), candidate(2)], stats: {} };
        if (channel === 'db:ignoreFaces') return { success: true };
        return { success: false };
    });
    (window as unknown as { ipcRenderer: { invoke: typeof invoke } }).ipcRenderer = { invoke };
});

const onReviewChanged = vi.fn();
// Held still, as the grouping state does: a new array on every render would make the face loader start over every time.
const UNGROUPABLE = [2, 3, 4];
const mount = (enabled = true) => renderHook(() => useSingleFaces({ enabled, ungroupableIds: UNGROUPABLE, onReviewChanged }));

describe('useSingleFaces', () => {
    it('starts neither the background check nor the face loading before the view is open', async () => {
        const { result } = mount(false);
        await act(async () => undefined);

        expect(calls('db:detectBackgroundFaces')).toHaveLength(0);
        expect(fetchFacesByIds).not.toHaveBeenCalled();
        expect(result.current.likelyCount).toBeUndefined();
    });

    it('lists the likely background faces first, labelled, then the other faces without a group, each face once', async () => {
        const { result } = mount();
        await waitFor(() => expect(result.current.faces).toHaveLength(4));

        expect(result.current.faces.map(face => [face.id, face.likelyBackground])).toEqual([[1, true], [2, true], [3, false], [4, false]]);
        expect(result.current.likelyCount).toBe(2);
        expect(result.current.total).toBe(4);
    });

    it('ignores every likely background face in one call, and only those', async () => {
        const { result } = mount();
        await waitFor(() => expect(result.current.likelyCount).toBe(2));

        await act(async () => { await result.current.ignoreAllLikely(); });

        expect(calls('db:ignoreFaces').map(([, ids]) => ids)).toEqual([[1, 2]]);
        expect(result.current.faces.map(face => face.id)).toEqual([3, 4]);
        expect(result.current.likelyCount).toBe(0);
        expect(result.current.total).toBe(2);
        expect(onReviewChanged).toHaveBeenCalled();
        expect(addToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'success', description: expect.stringContaining('Ignored 2 faces') }));
    });

    it('sends a very long list in chunks', async () => {
        invoke.mockImplementation(async (channel: string) => {
            if (channel === 'db:detectBackgroundFaces') return { success: true, candidates: Array.from({ length: 4500 }, (_, i) => candidate(i + 1)), stats: {} };
            return { success: true };
        });
        const { result } = mount();
        await waitFor(() => expect(result.current.likelyCount).toBe(4500));

        await act(async () => { await result.current.ignoreAllLikely(); });

        expect(calls('db:ignoreFaces').map(([, ids]) => (ids as number[]).length)).toEqual([2000, 2000, 500]);
    });

    it('asks before ignoring the selected faces, and ignores them only after the user agrees', async () => {
        const { result } = mount();
        await waitFor(() => expect(result.current.faces).toHaveLength(4));
        act(() => { result.current.toggle(3); });

        act(() => { result.current.ignoreSelected(); });
        expect(calls('db:ignoreFaces')).toHaveLength(0);
        await act(async () => { await showConfirm.mock.calls[0][0].onConfirm(); });

        expect(calls('db:ignoreFaces').map(([, ids]) => ids)).toEqual([[3]]);
        expect(result.current.selected.size).toBe(0);
    });

    it('keeps the faces when ignoring fails', async () => {
        invoke.mockImplementation(async (channel: string) => {
            if (channel === 'db:detectBackgroundFaces') return { success: true, candidates: [candidate(1)], stats: {} };
            throw new Error('database is locked');
        });
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const { result } = mount();
        await waitFor(() => expect(result.current.likelyCount).toBe(1));

        await act(async () => { await result.current.ignoreAllLikely(); });

        expect(result.current.faces.map(face => face.id)).toContain(1);
        expect(addToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
    });

    it('drops faces that were named elsewhere, without ignoring them', async () => {
        const { result } = mount();
        await waitFor(() => expect(result.current.faces).toHaveLength(4));

        act(() => { result.current.dropFaces([1, 3]); });

        expect(result.current.faces.map(face => face.id)).toEqual([2, 4]);
        expect(calls('db:ignoreFaces')).toHaveLength(0);
    });
});
