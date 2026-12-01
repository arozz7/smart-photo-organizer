import { describe, it, expect, vi, beforeEach } from 'vitest';

const handlers = new Map<string, () => unknown>();
vi.mock('electron', () => ({
    app: { getPath: () => '' },
    ipcMain: { handle: (channel: string, handler: () => unknown) => handlers.set(channel, handler) },
}));
vi.mock('../../../../electron/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import { registerFaceRepairHandlers } from '../../../../electron/ipc/faceRepairHandlers';
import type { FaceRepairService } from '../../../../electron/core/services/FaceRepairService';

const call = (channel: string) => handlers.get(channel)!();
const service = (parts: Partial<Record<keyof FaceRepairService, unknown>>) => parts as unknown as FaceRepairService;

describe('face repair requests', () => {
    beforeEach(() => handlers.clear());

    it('answers with what the service reports', () => {
        const status = { state: 'running', waiting: 4, skipped: 0, done: 2, secondsLeft: 8, error: null };
        registerFaceRepairHandlers(() => service({ getStatus: () => status }));

        expect(call('faceRepair:getStatus')).toEqual(status);
    });

    it('has nothing to report while the library cannot be read', () => {
        registerFaceRepairHandlers(() => service({ getStatus: () => { throw new Error('closed'); } }));

        expect(call('faceRepair:getStatus')).toMatchObject({ state: 'off', waiting: 0 });
    });

    it('starts and pauses the repair', async () => {
        const startRepair = vi.fn(async () => ({ success: true }));
        const pauseRepair = vi.fn();
        registerFaceRepairHandlers(() => service({ startRepair, pauseRepair }));

        expect(await call('faceRepair:start')).toEqual({ success: true });
        call('faceRepair:pause');

        expect(pauseRepair).toHaveBeenCalled();
    });

    it('says so when asked to start before the service exists', async () => {
        registerFaceRepairHandlers(() => null);

        expect(await call('faceRepair:start')).toMatchObject({ success: false });
    });
});
