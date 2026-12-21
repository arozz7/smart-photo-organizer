import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockHandle, getYawsByIds } = vi.hoisted(() => ({ mockHandle: vi.fn(), getYawsByIds: vi.fn() }));

vi.mock('electron', () => ({ ipcMain: { handle: mockHandle } }));
vi.mock('../../../electron/logger', () => ({ default: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
vi.mock('../../../electron/data/repositories/FaceRepository', () => ({ FaceRepository: { getYawsByIds } }));

import { registerFaceYawHandlers, MAX_YAW_IDS } from '../../../electron/ipc/faceYawHandlers';

type Handler = (event: unknown, payload?: unknown) => Promise<{ success: boolean; error?: string; yaws?: Record<number, number | null> }>;

function handler(): Handler {
    const entry = mockHandle.mock.calls.find(([name]: [string]) => name === 'faces:getYaws');
    if (!entry) throw new Error('Handler not registered');
    return entry[1] as Handler;
}

describe('faceYawHandlers', () => {
    beforeEach(() => {
        mockHandle.mockClear();
        getYawsByIds.mockReset();
        registerFaceYawHandlers();
    });

    it('returns the head angle of the faces asked for', async () => {
        getYawsByIds.mockReturnValue(new Map([[1, 12.5], [2, null]]));

        const answer = await handler()({}, { ids: [1, 2] });

        expect(getYawsByIds).toHaveBeenCalledWith([1, 2]);
        expect(answer).toEqual({ success: true, yaws: { 1: 12.5, 2: null } });
    });

    it.each([
        ['ids that are not whole positive numbers', { ids: [1, -2] }],
        ['more ids than the limit', { ids: Array.from({ length: MAX_YAW_IDS + 1 }, (_, i) => i + 1) }],
        ['an unknown field', { ids: [1], extra: true }],
        ['no payload', undefined],
    ])('refuses %s without reading', async (_label, payload) => {
        const answer = await handler()({}, payload);

        expect(answer.success).toBe(false);
        expect(getYawsByIds).not.toHaveBeenCalled();
    });

    it('turns a failed read into a failure instead of throwing', async () => {
        getYawsByIds.mockImplementation(() => { throw new Error('db locked'); });

        const answer = await handler()({}, { ids: [1] });

        expect(answer.success).toBe(false);
        expect(answer.error).toContain('db locked');
    });
});
