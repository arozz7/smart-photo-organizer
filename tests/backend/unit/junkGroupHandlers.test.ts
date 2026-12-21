import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockHandle, list } = vi.hoisted(() => ({ mockHandle: vi.fn(), list: vi.fn() }));

vi.mock('electron', () => ({ ipcMain: { handle: mockHandle } }));
vi.mock('../../../electron/logger', () => ({ default: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
vi.mock('../../../electron/core/services/JunkGroupDeps', () => ({ getJunkGroupService: () => ({ list }) }));

import { registerJunkGroupHandlers } from '../../../electron/ipc/junkGroupHandlers';

type Handler = (event: unknown, payload?: unknown) => Promise<{ success: boolean; error?: string; [key: string]: unknown }>;
const handler = () => mockHandle.mock.calls.find(([name]: [string]) => name === 'junk:list')![1] as Handler;

describe('junkGroupHandlers', () => {
    beforeEach(() => {
        mockHandle.mockClear();
        list.mockReset();
        registerJunkGroupHandlers();
    });

    it('lists the junk groups for the share asked for', async () => {
        list.mockReturnValue({ ready: true, groups: [{ faceIds: [1, 2], share: 1 }], faces: 2, cutoff: 0.55, minShare: 0.65 });

        const answer = await handler()({}, { minShare: 0.65 });

        expect(list).toHaveBeenCalledWith(0.65);
        expect(answer).toEqual({ success: true, ready: true, groups: [{ faceIds: [1, 2], share: 1 }], faces: 2, cutoff: 0.55, minShare: 0.65 });
    });

    it('uses the default share when none is asked for', async () => {
        list.mockReturnValue({ ready: false, groups: [], faces: 0, cutoff: 0.55, minShare: 0.8 });

        await handler()({}, undefined);

        expect(list).toHaveBeenCalledWith(undefined);
    });

    it.each([
        ['a share over 1', { minShare: 1.5 }],
        ['a share that is not a number', { minShare: 'most' }],
        ['an unknown field', { minShare: 0.8, ids: [1] }],
    ])('refuses %s', async (_label, payload) => {
        expect((await handler()({}, payload)).success).toBe(false);
        expect(list).not.toHaveBeenCalled();
    });

    it('reports a failure instead of throwing', async () => {
        list.mockImplementation(() => { throw new Error('database is locked'); });

        const answer = await handler()({}, {});

        expect(answer.success).toBe(false);
        expect(answer.error).toContain('database is locked');
    });
});
