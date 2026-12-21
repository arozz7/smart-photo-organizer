import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockHandle, remove } = vi.hoisted(() => ({ mockHandle: vi.fn(), remove: vi.fn() }));

vi.mock('electron', () => ({ ipcMain: { handle: mockHandle } }));
vi.mock('../../../electron/logger', () => ({ default: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
vi.mock('../../../electron/data/repositories/FaceRemovalRepository', () => ({ FaceRemovalRepository: { remove } }));

import { registerFaceRemovalHandlers, MAX_REMOVE_IDS } from '../../../electron/ipc/faceRemovalHandlers';

type Handler = (event: unknown, payload?: unknown) => Promise<{ success: boolean; error?: string; removed?: number; refused?: number }>;

function handler(): Handler {
    const entry = mockHandle.mock.calls.find(([name]: [string]) => name === 'faces:remove');
    if (!entry) throw new Error('Handler not registered');
    return entry[1] as Handler;
}

describe('faceRemovalHandlers', () => {
    beforeEach(() => {
        mockHandle.mockClear();
        remove.mockReset();
        registerFaceRemovalHandlers();
    });

    it('removes the faces asked for and reports how many were removed and refused', async () => {
        remove.mockReturnValue({ removed: 2, refused: 1 });

        const answer = await handler()({}, { ids: [1, 2, 3] });

        expect(remove).toHaveBeenCalledWith([1, 2, 3]);
        expect(answer).toEqual({ success: true, removed: 2, refused: 1 });
    });

    it.each([
        ['ids that are not whole positive numbers', { ids: [1, -2] }],
        ['no ids', { ids: [] }],
        ['more ids than the limit', { ids: Array.from({ length: MAX_REMOVE_IDS + 1 }, (_, i) => i + 1) }],
        ['an unknown field', { ids: [1], includeAssigned: true }],
        ['no payload', undefined],
    ])('refuses %s without removing anything', async (_label, payload) => {
        const answer = await handler()({}, payload);

        expect(answer.success).toBe(false);
        expect(remove).not.toHaveBeenCalled();
    });

    it('turns a failure into an answer instead of throwing', async () => {
        remove.mockImplementation(() => { throw new Error('db locked'); });

        const answer = await handler()({}, { ids: [1] });

        expect(answer.success).toBe(false);
    });
});
