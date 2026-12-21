/**
 * @vitest-environment happy-dom
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { loadFaces, loadPeople, refreshUnassignedCount, addToast } = vi.hoisted(() => ({ loadFaces: vi.fn(), loadPeople: vi.fn(), refreshUnassignedCount: vi.fn(), addToast: vi.fn() }));
vi.mock('../../../../src/context/PeopleContext', () => ({ usePeople: () => ({ loadFaces, loadPeople, refreshUnassignedCount }) }));
vi.mock('../../../../src/context/ToastContext', () => ({ useToast: () => ({ addToast }) }));

import { useNonFaceSuggestions } from '../../../../src/hooks/useNonFaceSuggestions';
import { usePictureSuggestions } from '../../../../src/hooks/usePictureSuggestions';
import { useDoubtfulFaces } from '../../../../src/hooks/useDoubtfulFaces';

const invoke = vi.fn();
const calls = (channel: string) => invoke.mock.calls.filter(([name]) => name === channel);
const tile = (faceId: number) => ({ faceId, score: 0.3, box: { x: 1, y: 2, width: 3, height: 4 }, photoId: faceId * 10 });

/** A fake main process with these faces in the list; `extra` answers any other channel. */
function mainProcess(listChannel: string, ids: number[], extra: Record<string, unknown> = {}) {
    invoke.mockImplementation(async (channel: string) => {
        if (channel === listChannel) return { success: true, faces: ids.map(tile) };
        if (channel in extra) return extra[channel];
        return { success: false };
    });
}

async function loaded<T>(hook: () => T, ids: number[], select: (ctrl: T) => void) {
    const rendered = renderHook(hook);
    await waitFor(() => expect((rendered.result.current as { tiles: unknown[] }).tiles).toHaveLength(ids.length));
    act(() => select(rendered.result.current));
    return rendered;
}

beforeEach(() => {
    vi.clearAllMocks();
    (window as unknown as { ipcRenderer: { invoke: typeof invoke } }).ipcRenderer = { invoke };
});

describe('Remove the selected faces (Edge Cases)', () => {
    describe('Not a Face?', () => {
        it('removes the selected faces and takes them out of the list', async () => {
            mainProcess('nonface:list', [1, 2, 3], { 'faces:remove': { success: true, removed: 2, refused: 0 } });
            const { result } = await loaded(() => useNonFaceSuggestions({ enabled: true }), [1, 2, 3], ctrl => { ctrl.toggle(1); ctrl.toggle(3); });

            await act(async () => { await result.current.removeSelected(); });

            expect(calls('faces:remove')).toEqual([['faces:remove', { ids: [1, 3] }]]);
            expect(result.current.tiles.map(t => t.faceId)).toEqual([2]);
            expect(result.current.selectedIds.size).toBe(0);
            expect(refreshUnassignedCount).toHaveBeenCalled();
        });

        it('keeps the list as it is when the removal fails', async () => {
            mainProcess('nonface:list', [1, 2], { 'faces:remove': { success: false, error: 'disk full' } });
            const { result } = await loaded(() => useNonFaceSuggestions({ enabled: true }), [1, 2], ctrl => ctrl.toggle(1));

            await act(async () => { await result.current.removeSelected(); });

            expect(result.current.tiles.map(t => t.faceId)).toEqual([1, 2]);
            expect(addToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
        });

        it('does nothing without a selection', async () => {
            mainProcess('nonface:list', [1, 2], { 'faces:remove': { success: true, removed: 0, refused: 0 } });
            const { result } = await loaded(() => useNonFaceSuggestions({ enabled: true }), [1, 2], () => undefined);

            await act(async () => { await result.current.removeSelected(); });

            expect(calls('faces:remove')).toHaveLength(0);
        });
    });

    describe('Pictures?', () => {
        it('removes the selected faces of the list and takes them out of it', async () => {
            mainProcess('picture:list', [4, 5], { 'faces:remove': { success: true, removed: 1, refused: 0 } });
            const { result } = await loaded(() => usePictureSuggestions({ enabled: true }), [4, 5], ctrl => ctrl.toggle(5));

            await act(async () => { await result.current.removeSelected(); });

            expect(calls('faces:remove')).toEqual([['faces:remove', { ids: [5] }]]);
            expect(result.current.tiles.map(t => t.faceId)).toEqual([4]);
        });
    });

    describe('Doubtful faces (they belong to a person)', () => {
        it('takes the faces out of their person first, then removes exactly the ones that were taken out', async () => {
            mainProcess('doubtful:list', [7, 8], {
                'doubtful:ignore': { success: true, changedIds: [7] },
                'faces:remove': { success: true, removed: 1, refused: 0 },
            });
            const { result } = await loaded(() => useDoubtfulFaces({ enabled: true }), [7, 8], ctrl => { ctrl.toggle(7); ctrl.toggle(8); });

            await act(async () => { await result.current.removeSelected(); });

            const order = invoke.mock.calls.map(([name]) => name).filter(name => name === 'doubtful:ignore' || name === 'faces:remove');
            expect(order).toEqual(['doubtful:ignore', 'faces:remove']);
            expect(calls('faces:remove')).toEqual([['faces:remove', { ids: [7] }]]);
            expect(result.current.tiles.map(t => t.faceId)).toEqual([8]);
        });

        it('removes nothing when taking the faces out of their person fails', async () => {
            mainProcess('doubtful:list', [7], { 'doubtful:ignore': { success: false, error: 'busy' } });
            const { result } = await loaded(() => useDoubtfulFaces({ enabled: true }), [7], ctrl => ctrl.toggle(7));

            await act(async () => { await result.current.removeSelected(); });

            expect(calls('faces:remove')).toHaveLength(0);
            expect(result.current.tiles.map(t => t.faceId)).toEqual([7]);
        });
    });
});
