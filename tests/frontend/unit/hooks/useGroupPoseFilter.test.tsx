/**
 * @vitest-environment happy-dom
 */
import { renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { addToast } = vi.hoisted(() => ({ addToast: vi.fn() }));
vi.mock('../../../../src/context/ToastContext', () => ({ useToast: () => ({ addToast }) }));

import { useGroupPoseFilter } from '../../../../src/hooks/useGroupPoseFilter';
import type { PoseFilterMode } from '../../../../src/utils/poseFilter';

const invoke = vi.fn();
const yaws: Record<number, number> = { 1: 0, 2: 80, 3: 10, 4: -70 };
const groups = [{ faces: [1, 2] }, { faces: [3, 4] }, { faces: [2, 4] }];

describe('useGroupPoseFilter', () => {
    beforeEach(() => {
        addToast.mockReset();
        invoke.mockReset();
        invoke.mockImplementation(async (_channel: string, payload: { ids: number[] }) => ({
            success: true, yaws: Object.fromEntries(payload.ids.filter(id => id in yaws).map(id => [id, yaws[id]])),
        }));
        (window as unknown as { ipcRenderer: { invoke: typeof invoke } }).ipcRenderer = { invoke };
    });

    it('shows every group as it is under All Poses, without asking the main process', () => {
        const { result } = renderHook(() => useGroupPoseFilter(groups, 'all'));

        expect(result.current.groups.map(group => group.faces)).toEqual([[1, 2], [3, 4], [2, 4]]);
        expect(result.current.ready).toBe(true);
        expect(invoke).not.toHaveBeenCalled();
    });

    it('asks once for the angles of the faces, then narrows the groups, and does not ask again when the mode changes', async () => {
        const { result, rerender } = renderHook(({ mode }: { mode: PoseFilterMode }) => useGroupPoseFilter(groups, mode), { initialProps: { mode: 'profile' as PoseFilterMode } });

        expect(result.current.ready).toBe(false);
        expect(result.current.groups).toEqual([]);
        await waitFor(() => expect(result.current.ready).toBe(true));
        expect(result.current.groups.map(group => group.faces)).toEqual([[2], [4], [2, 4]]);
        expect(invoke).toHaveBeenCalledTimes(1);
        expect(invoke).toHaveBeenCalledWith('faces:getYaws', { ids: [1, 2, 3, 4] });

        rerender({ mode: 'frontal' });

        expect(result.current.groups.map(group => group.faces)).toEqual([[1], [3]]);
        expect(invoke).toHaveBeenCalledTimes(1);
    });

    it('keeps the same face lists when the groups are only updated (a row that reloads on a new list would flash)', async () => {
        const { result, rerender } = renderHook(({ list }: { list: { faces: number[]; suggestion?: string }[] }) => useGroupPoseFilter(list, 'profile'), {
            initialProps: { list: [{ faces: [1, 2] }, { faces: [3, 4] }] },
        });
        await waitFor(() => expect(result.current.ready).toBe(true));
        const before = result.current.groups;

        // A row reported its suggestion: the groups come back as new objects, the faces unchanged.
        rerender({ list: [{ faces: [1, 2], suggestion: 'Ann' }, { faces: [3, 4] }] });

        expect(result.current.groups[0].suggestion).toBe('Ann');
        expect(result.current.groups[0].faces).toBe(before[0].faces);
        expect(result.current.groups[0].allFaces).toBe(before[0].allFaces);
        expect(result.current.groups[1].faces).toBe(before[1].faces);
    });

    it('does not ask forever about a face the main process does not know', async () => {
        const { result } = renderHook(() => useGroupPoseFilter([{ faces: [1, 99] }], 'frontal'));

        await waitFor(() => expect(result.current.ready).toBe(true));
        expect(result.current.groups.map(group => group.faces)).toEqual([[1, 99]]);
        expect(invoke).toHaveBeenCalledTimes(1);
    });

    it('says so and shows every group when the angles cannot be read', async () => {
        invoke.mockResolvedValue({ success: false, error: 'db locked' });

        const { result } = renderHook(() => useGroupPoseFilter(groups, 'profile'));

        await waitFor(() => expect(result.current.ready).toBe(true));
        expect(result.current.groups.map(group => group.faces)).toEqual([[1, 2], [3, 4], [2, 4]]);
        expect(addToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
    });
});
