import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockHandle, listRemoved, countRemoved, restore, getIgnoredFaces } = vi.hoisted(() => ({ mockHandle: vi.fn(), listRemoved: vi.fn(), countRemoved: vi.fn(), restore: vi.fn(), getIgnoredFaces: vi.fn() }));

vi.mock('electron', () => ({ ipcMain: { handle: mockHandle } }));
vi.mock('../../../electron/logger', () => ({ default: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
vi.mock('../../../electron/data/repositories/FaceRemovalRepository', () => ({ FaceRemovalRepository: { listRemoved, countRemoved } }));
vi.mock('../../../electron/data/repositories/FaceRepository', () => ({ FaceRepository: { getIgnoredFaces } }));
vi.mock('../../../electron/core/services/RemovedFaceRestoreDeps', () => ({ getRemovedFaceRestoreService: () => ({ restore }) }));

import { registerRemovedFaceHandlers, MAX_RESTORE_IDS } from '../../../electron/ipc/removedFaceHandlers';

type Answer = { success: boolean; error?: string; [key: string]: unknown };
type Handler = (event: unknown, payload?: unknown) => Promise<Answer>;
const handler = (channel: string) => mockHandle.mock.calls.find(([name]: [string]) => name === channel)![1] as Handler;

describe('removedFaceHandlers', () => {
    beforeEach(() => {
        mockHandle.mockClear();
        listRemoved.mockReset();
        countRemoved.mockReset();
        restore.mockReset();
        getIgnoredFaces.mockReset();
        registerRemovedFaceHandlers();
    });

    it('lists a page of removed faces with the counts', async () => {
        listRemoved.mockReturnValue([{ faceId: 1 }]);
        countRemoved.mockReturnValue({ total: 5, user: 3, background: 2 });

        const answer = await handler('removed:list')({}, { source: 'user', offset: 10, limit: 50 });

        expect(listRemoved).toHaveBeenCalledWith('user', 10, 50);
        expect(answer).toEqual({ success: true, faces: [{ faceId: 1 }], counts: { total: 5, user: 3, background: 2 } });
    });

    it.each([
        ['an unknown source', { source: 'everyone', offset: 0, limit: 10 }],
        ['a negative offset', { source: 'all', offset: -1, limit: 10 }],
        ['a limit over 500', { source: 'all', offset: 0, limit: 501 }],
        ['an unknown field', { source: 'all', offset: 0, limit: 10, ids: [1] }],
        ['no payload', undefined],
    ])('refuses to list with %s', async (_label, payload) => {
        expect((await handler('removed:list')({}, payload)).success).toBe(false);
        expect(listRemoved).not.toHaveBeenCalled();
    });

    it('lists a page of ignored faces of one source with the counts of every source', async () => {
        getIgnoredFaces.mockReturnValue({ faces: [{ id: 1 }], total: 4, counts: { total: 9, user: 5, background: 4 } });

        const answer = await handler('db:getIgnoredFaces')({}, { page: 2, limit: 150, order: 'desc', source: 'background_verification' });

        expect(getIgnoredFaces).toHaveBeenCalledWith(2, 150, 'desc', 'background_verification');
        expect(answer).toEqual({ success: true, faces: [{ id: 1 }], total: 4, counts: { total: 9, user: 5, background: 4 } });
    });

    it('lists all ignored faces when no source is given', async () => {
        getIgnoredFaces.mockReturnValue({ faces: [], total: 0, counts: { total: 0, user: 0, background: 0 } });

        await handler('db:getIgnoredFaces')({}, undefined);

        expect(getIgnoredFaces).toHaveBeenCalledWith(1, 50, 'asc', 'all');
    });

    it.each([
        ['an unknown source', { source: 'everyone' }],
        ['a page below 1', { page: 0 }],
        ['a limit over 500', { limit: 501 }],
        ['an unknown order', { order: 'random' }],
        ['an unknown field', { ids: [1] }],
    ])('refuses to list ignored faces with %s', async (_label, payload) => {
        expect((await handler('db:getIgnoredFaces')({}, payload)).success).toBe(false);
        expect(getIgnoredFaces).not.toHaveBeenCalled();
    });

    it('restores the faces asked for and reports how many and in how many photos', async () => {
        restore.mockResolvedValue({ restored: 2, photos: 1 });

        const answer = await handler('removed:restore')({}, { ids: [1, 2] });

        expect(restore).toHaveBeenCalledWith([1, 2]);
        expect(answer).toEqual({ success: true, restored: 2, photos: 1 });
    });

    it.each([
        ['no ids', { ids: [] }],
        ['ids that are not whole positive numbers', { ids: [1, 0] }],
        ['more ids than the limit', { ids: Array.from({ length: MAX_RESTORE_IDS + 1 }, (_, i) => i + 1) }],
        ['an unknown field', { ids: [1], clean: true }],
        ['no payload', undefined],
    ])('refuses to restore with %s', async (_label, payload) => {
        expect((await handler('removed:restore')({}, payload)).success).toBe(false);
        expect(restore).not.toHaveBeenCalled();
    });

    it('turns a failure into an answer instead of throwing', async () => {
        restore.mockRejectedValue(new Error('db locked'));

        expect((await handler('removed:restore')({}, { ids: [1] })).success).toBe(false);
    });
});
