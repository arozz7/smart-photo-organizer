import { describe, it, expect, vi, beforeEach } from 'vitest';

const { handlers, calls } = vi.hoisted(() => ({
    handlers: new Map<string, (...args: unknown[]) => unknown>(),
    calls: [] as string[],
}));

vi.mock('electron', () => ({
    ipcMain: { handle: (channel: string, fn: (...args: unknown[]) => unknown) => handlers.set(channel, fn) },
    shell: {},
    app: {
        relaunch: () => calls.push('relaunch'),
        quit: () => calls.push('quit'),
        exit: () => calls.push('exit'),
    },
}));
vi.mock('../../../electron/logger', () => ({ default: { getLogPath: vi.fn(), info: vi.fn(), error: vi.fn() } }));

import { registerAppHandlers } from '../../../electron/ipc/appHandlers';

describe('app:relaunch', () => {
    beforeEach(() => {
        handlers.clear();
        calls.length = 0;
        registerAppHandlers(() => null);
    });

    it('starts the app again after a normal quit, so running work is finished and saved first', () => {
        handlers.get('app:relaunch')!();

        // quit, never exit: only quit runs the shutdown that stops the services.
        expect(calls).toEqual(['relaunch', 'quit']);
    });
});
