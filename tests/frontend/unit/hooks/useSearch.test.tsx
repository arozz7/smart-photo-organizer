// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSearch } from '../../../../src/hooks/useSearch';

type Reply = { photos: unknown[]; total: number; unindexed?: number; problem?: string };
let pending: { args: any; answer: (reply: Reply) => void }[] = [];

beforeEach(() => {
    pending = [];
    (window as any).ipcRenderer = {
        invoke: vi.fn((channel: string, args: any) => channel === 'db:getPhotos'
            ? new Promise(answer => pending.push({ args, answer }))
            : Promise.resolve(channel === 'db:getAllTags' || channel === 'db:getFolders' || channel === 'db:getPeople' ? [] : {})),
    };
});

describe('useSearch', () => {
    it('shows the answer to the latest search, although an earlier one answers after it', async () => {
        const { result } = renderHook(() => useSearch());
        await act(async () => { result.current.searchByDescription('a dog'); });
        await act(async () => { result.current.setFilter({ year: 2024 }); });

        await act(async () => { pending[1].answer({ photos: [{ id: 2 }], total: 1 }); });
        await act(async () => { pending[0].answer({ photos: [{ id: 1 }], total: 1 }); });

        expect(result.current.photos).toEqual([{ id: 2 }]);
        expect(result.current.loading).toBe(false);
    });

    it('passes on why a description could not be searched and how many photos are not indexed', async () => {
        const { result } = renderHook(() => useSearch());
        await act(async () => { result.current.searchByDescription('a dog'); });
        await act(async () => { pending[0].answer({ photos: [], total: 0, unindexed: 7, problem: 'no-model' }); });

        expect([result.current.problem, result.current.unindexed]).toEqual(['no-model', 7]);
    });

    it('drops the description when a compound filter is applied, as the two do not combine', async () => {
        const { result } = renderHook(() => useSearch());
        await act(async () => { result.current.searchByDescription('a dog'); });
        await act(async () => { result.current.setCompoundFilter({ logic: 'AND', groups: [] }); });

        expect(result.current.filter).toEqual({});
    });
});
