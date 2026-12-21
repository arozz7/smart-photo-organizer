import { describe, it, expect, vi, beforeEach } from 'vitest';

const handlers = new Map<string, () => unknown>();
vi.mock('electron', () => ({
    app: { getPath: () => '' },
    ipcMain: { handle: (channel: string, handler: () => unknown) => handlers.set(channel, handler) },
}));
vi.mock('../../../../electron/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import { registerBackgroundWorkHandlers } from '../../../../electron/ipc/backgroundWorkHandlers';
import type { BackgroundWorkService } from '../../../../electron/core/services/backgroundWork/BackgroundWorkService';

const ask = () => handlers.get('background:getWork')!();
const serviceWith = (getWork: () => unknown) => ({ getWork }) as unknown as BackgroundWorkService;
const job = { id: 'captions', label: 'Photo descriptions', state: 'running', detail: null, remaining: 3, lastProblem: null, setAside: null, controls: [] };

describe('background work request', () => {
    beforeEach(() => handlers.clear());

    it('answers with the jobs the service reports', async () => {
        registerBackgroundWorkHandlers(() => serviceWith(async () => [job]));

        expect(await ask()).toEqual([job]);
    });

    it('has nothing to report before the service exists', async () => {
        registerBackgroundWorkHandlers(() => null);

        expect(await ask()).toEqual([]);
    });

    it('has nothing to report when the service fails', async () => {
        registerBackgroundWorkHandlers(() => serviceWith(async () => { throw new Error('closed'); }));

        expect(await ask()).toEqual([]);
    });

    it('sends nothing that does not match the contract', async () => {
        registerBackgroundWorkHandlers(() => serviceWith(async () => [{ ...job, state: 'sleeping' }]));

        expect(await ask()).toEqual([]);
    });
});
