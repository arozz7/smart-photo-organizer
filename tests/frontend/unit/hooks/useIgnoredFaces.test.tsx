/**
 * @vitest-environment happy-dom
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../../../src/context/PeopleContext', () => ({ usePeople: () => ({ loadFaces: vi.fn() }) }));

import { useIgnoredFaces } from '../../../../src/hooks/useIgnoredFaces';

const invoke = vi.fn();
const listCalls = () => invoke.mock.calls.filter(([name]) => name === 'db:getIgnoredFaces');
const counts = { total: 9, user: 5, background: 4 };

beforeEach(() => {
    vi.clearAllMocks();
    invoke.mockImplementation(async (channel: string, payload?: { source?: string }) => channel === 'db:getIgnoredFaces'
        ? { success: true, faces: [{ id: 1 }], total: payload?.source === 'background_verification' ? 4 : 9, counts }
        : { success: true });
    (window as unknown as { ipcRenderer: { invoke: typeof invoke } }).ipcRenderer = { invoke };
});

describe('useIgnoredFaces, who ignored the face', () => {
    it('lists every ignored face first, with the counts of each source', async () => {
        const { result } = renderHook(() => useIgnoredFaces({ enabled: true }));

        await waitFor(() => expect(result.current.counts).toEqual(counts));

        expect(result.current.source).toBe('all');
        expect(listCalls()[0][1]).toMatchObject({ source: 'all' });
        expect(result.current.totalCount).toBe(9);
    });

    it('lists one source again from the first page when the choice changes', async () => {
        const { result } = renderHook(() => useIgnoredFaces({ enabled: true }));
        await waitFor(() => expect(result.current.counts).not.toBeNull());

        act(() => result.current.setSource('background_verification'));

        await waitFor(() => expect(result.current.totalCount).toBe(4));
        expect(listCalls().at(-1)![1]).toMatchObject({ source: 'background_verification', page: 1 });
        expect(result.current.counts).toEqual(counts);
    });

    it('asks for nothing while its tab is closed', async () => {
        renderHook(() => useIgnoredFaces({ enabled: false }));
        await act(async () => undefined);

        expect(listCalls()).toHaveLength(0);
    });
});
