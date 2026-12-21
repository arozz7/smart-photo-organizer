/**
 * @vitest-environment happy-dom
 */
import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TestProviders } from '../../mocks/mockProviders';
import { mockIpcRenderer } from '../../setup';

interface ConfirmOptions { title: string; description: string; confirmLabel: string; variant?: string; onConfirm: () => Promise<void> | void }
const confirms: ConfirmOptions[] = [];

vi.mock('../../../../src/context/AlertContext', async (importOriginal) => {
    const original = await importOriginal<typeof import('../../../../src/context/AlertContext')>();
    return {
        ...original,
        useAlert: () => ({ showAlert: vi.fn(), showConfirm: (options: ConfirmOptions) => { confirms.push(options); } }),
    };
});

import { usePeopleCluster } from '../../../../src/hooks/usePeopleCluster';

async function loadedHook(removeAnswer: unknown = { success: true, removed: 2, refused: 0 }) {
    mockIpcRenderer.invoke.mockImplementation((channel) => {
        if (channel === 'ai:getClusteredFaces') return Promise.resolve({ clusters: [[1, 2], [3, 4]], singles: [5] });
        if (channel === 'faces:remove') return Promise.resolve(removeAnswer);
        return Promise.resolve({ success: true });
    });
    const hook = renderHook(() => usePeopleCluster(), { wrapper: TestProviders });
    await act(async () => { await hook.result.current.loadClusteredFaces(); });
    return hook;
}

const removeCalls = () => mockIpcRenderer.invoke.mock.calls.filter(([channel]) => channel === 'faces:remove');

describe('usePeopleCluster: Remove (not a face)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        confirms.length = 0;
    });

    it('asks first, naming the number of faces and that it cannot be undone, and removes nothing yet', async () => {
        const { result } = await loadedHook();

        act(() => { result.current.handleRemoveFaces([1, 2]); });

        expect(confirms).toHaveLength(1);
        expect(confirms[0].description).toContain('2 faces');
        expect(confirms[0].description).toContain('cannot be undone');
        expect(confirms[0].variant).toBe('danger');
        expect(removeCalls()).toHaveLength(0);
    });

    it('removes the faces and takes them out of the groups once confirmed', async () => {
        const { result } = await loadedHook();
        act(() => { result.current.handleRemoveFaces([1, 2]); });

        await act(async () => { await confirms[0].onConfirm(); });

        expect(removeCalls()).toEqual([['faces:remove', { ids: [1, 2] }]]);
        expect(result.current.clusters.map(c => c.faces)).toEqual([[3, 4]]);
    });

    it('sends no more than 5,000 faces in one call', async () => {
        const { result } = await loadedHook();
        const ids = Array.from({ length: 5001 }, (_, i) => i + 100);
        act(() => { result.current.handleRemoveFaces(ids); });

        await act(async () => { await confirms[0].onConfirm(); });

        expect(removeCalls().map(([, payload]) => (payload as { ids: number[] }).ids.length)).toEqual([5000, 1]);
    });

    it('keeps the faces in the list when the removal fails', async () => {
        const { result } = await loadedHook({ success: false, error: 'disk full' });
        act(() => { result.current.handleRemoveFaces([1, 2]); });

        await act(async () => { await confirms[0].onConfirm(); });

        expect(result.current.clusters.map(c => c.faces)).toEqual([[1, 2], [3, 4]]);
    });
});
