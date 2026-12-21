import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockHandle, service } = vi.hoisted(() => ({
    mockHandle: vi.fn(),
    service: { preview: vi.fn(), run: vi.fn(), stop: vi.fn(), status: vi.fn(), isRunning: vi.fn() },
}));

vi.mock('electron', () => ({ ipcMain: { handle: mockHandle } }));
vi.mock('../../../electron/logger', () => ({ default: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
vi.mock('../../../electron/core/services/IgnoredFaceCleanupDeps', () => ({ getIgnoredFaceCleanupService: () => service }));

import { registerIgnoredCleanupHandlers } from '../../../electron/ipc/ignoredCleanupHandlers';

type Answer = { success: boolean; error?: string; [key: string]: unknown };
type Handler = (event: unknown, payload?: unknown) => Promise<Answer>;

function handler(channel: string): Handler {
    const entry = mockHandle.mock.calls.find(([name]: [string]) => name === channel);
    if (!entry) throw new Error(`Handler ${channel} not registered`);
    return entry[1] as Handler;
}

describe('ignoredCleanupHandlers', () => {
    beforeEach(() => {
        mockHandle.mockClear();
        Object.values(service).forEach(fn => fn.mockReset());
        service.isRunning.mockReturnValue(false);
        service.status.mockReturnValue({ state: 'backing-up', total: 5, removed: 0, refused: 0 });
        service.run.mockResolvedValue({ state: 'done' });
        registerIgnoredCleanupHandlers();
    });

    it('previews the counts per source', async () => {
        service.preview.mockReturnValue({ user: 3, background: 2 });

        expect(await handler('cleanup:preview')({})).toEqual({ success: true, counts: { user: 3, background: 2 } });
    });

    it('starts the run for the chosen sources and answers at once, without waiting for it to finish', async () => {
        service.run.mockReturnValue(new Promise(() => undefined));

        const answer = await handler('cleanup:start')({}, { sources: ['user'] });

        expect(service.run).toHaveBeenCalledWith(['user']);
        expect(answer).toEqual({ success: true });
    });

    it('answers with the reason when the run cannot start (for instance the re-check is running)', async () => {
        service.status.mockReturnValue({ state: 'error', total: 0, removed: 0, refused: 0, error: 'The re-check of ignored faces is running' });

        const answer = await handler('cleanup:start')({}, { sources: ['user'] });

        expect(answer).toEqual({ success: false, error: 'The re-check of ignored faces is running' });
    });

    it('does not start a second run', async () => {
        service.isRunning.mockReturnValue(true);

        const answer = await handler('cleanup:start')({}, { sources: ['user'] });

        expect(answer.success).toBe(false);
        expect(service.run).not.toHaveBeenCalled();
    });

    it.each([
        ['an unknown source', { sources: ['everyone'] }],
        ['no source', { sources: [] }],
        ['an unknown field', { sources: ['user'], ids: [1] }],
        ['no payload', undefined],
    ])('refuses %s without starting', async (_label, payload) => {
        const answer = await handler('cleanup:start')({}, payload);

        expect(answer.success).toBe(false);
        expect(service.run).not.toHaveBeenCalled();
    });

    it('stops the run and reports its status', async () => {
        expect(await handler('cleanup:stop')({})).toEqual({ success: true });
        expect(service.stop).toHaveBeenCalled();
        expect(await handler('cleanup:status')({})).toEqual({ success: true, status: { state: 'backing-up', total: 5, removed: 0, refused: 0 } });
    });
});
