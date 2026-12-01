import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockHandle, service } = vi.hoisted(() => ({
    mockHandle: vi.fn(),
    service: { getStatus: vi.fn(), setEnabled: vi.fn(), nextBatch: vi.fn(), neverScannedAmong: vi.fn() },
}));

vi.mock('electron', () => ({ ipcMain: { handle: mockHandle } }));
vi.mock('../../../electron/logger', () => ({ default: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
vi.mock('../../../electron/core/services/UnscannedScanDeps', () => ({ getUnscannedScanService: () => service }));

import { registerUnscannedHandlers } from '../../../electron/ipc/unscannedHandlers';

type Handler = (event: unknown, payload?: unknown) => Promise<{ success: boolean; error?: string } & Record<string, unknown>>;
const handler = (channel: string) => mockHandle.mock.calls.find(([name]: [string]) => name === channel)![1] as Handler;
const STATUS = { enabled: true, waiting: 10, failed: 0, unreachable: 0 };

describe('unscannedHandlers', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        service.getStatus.mockReturnValue(STATUS);
        service.nextBatch.mockResolvedValue([{ id: 1, file_path: 'a.jpg' }]);
        service.neverScannedAmong.mockReturnValue([2]);
        registerUnscannedHandlers();
    });

    it('reports the status', async () => {
        expect(await handler('unscanned:getStatus')({})).toEqual({ success: true, status: STATUS });
    });

    it('saves the switch and answers with the new status', async () => {
        expect(await handler('unscanned:setEnabled')({}, { enabled: true })).toEqual({ success: true, status: STATUS });
        expect(service.setEnabled).toHaveBeenCalledWith(true);
    });

    it('hands out the next batch', async () => {
        expect(await handler('unscanned:nextBatch')({}, { queuedIds: [3] })).toEqual({ success: true, photos: [{ id: 1, file_path: 'a.jpg' }] });
        expect(service.nextBatch).toHaveBeenCalledWith([3]);
    });

    it('says which photos were never scanned', async () => {
        expect(await handler('unscanned:among')({}, { ids: [1, 2] })).toEqual({ success: true, ids: [2] });
    });

    it.each([
        ['unscanned:setEnabled', { enabled: 'yes' }],
        ['unscanned:setEnabled', null],
        ['unscanned:nextBatch', { queuedIds: ['1'] }],
        ['unscanned:nextBatch', {}],
        ['unscanned:among', { ids: [1.5] }],
        ['unscanned:among', null],
    ])('refuses an invalid request on %s', async (channel, payload) => {
        expect((await handler(channel)({}, payload)).success).toBe(false);
        expect(service.setEnabled).not.toHaveBeenCalled();
        expect(service.nextBatch).not.toHaveBeenCalled();
        expect(service.neverScannedAmong).not.toHaveBeenCalled();
    });

    it('turns a thrown error into a failure', async () => {
        service.getStatus.mockImplementation(() => { throw new Error('db locked'); });

        expect((await handler('unscanned:getStatus')({})).error).toContain('db locked');
    });
});
