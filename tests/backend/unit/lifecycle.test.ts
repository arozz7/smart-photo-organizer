import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../../electron/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import { createQuitHandler, QUIT_DEADLINE_MS } from '../../../electron/lifecycle/quitHandler';
import { claimSingleInstance, showRunningWindow } from '../../../electron/lifecycle/singleInstance';
import { ServiceManager } from '../../../electron/core/services/ServiceManager';

describe('quitting', () => {
    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });

    function setup(stopServices: () => Promise<string[]>) {
        const calls: string[] = [];
        const quit = createQuitHandler({
            requestShutdown: () => calls.push('request'),
            stopServices: () => { calls.push('stop'); return stopServices(); },
            recordCleanShutdown: () => calls.push('clean'),
            quit: () => calls.push('quit'),
            forceExit: () => calls.push('force'),
        });
        const press = () => { const event = { preventDefault: vi.fn() }; quit(event); return event; };
        return { calls, press };
    }

    it('holds the quit until the services have stopped, records a clean shutdown and then quits', async () => {
        const { calls, press } = setup(async () => []);

        const event = press();
        await vi.advanceTimersByTimeAsync(0);

        expect(event.preventDefault).toHaveBeenCalled();
        expect(calls).toEqual(['request', 'stop', 'clean', 'quit']);
        expect(press().preventDefault).not.toHaveBeenCalled(); // the app's own quit goes through
    });

    it('ignores further quit requests while the services are still stopping', async () => {
        const { calls, press } = setup(() => new Promise(() => undefined));
        press();

        const second = press();

        expect(second.preventDefault).toHaveBeenCalled();
        expect(calls).toEqual(['request', 'stop']);
    });

    it('forces the exit at the deadline when stopping never finishes', async () => {
        const { calls, press } = setup(() => new Promise(() => undefined));
        press();

        await vi.advanceTimersByTimeAsync(QUIT_DEADLINE_MS);

        expect(calls).toEqual(['request', 'stop', 'force']);
    });

    it('does not record a clean shutdown when a service did not stop', async () => {
        const { calls, press } = setup(async () => ['BackgroundCaptionService']);

        press();
        await vi.advanceTimersByTimeAsync(0);

        expect(calls).toEqual(['request', 'stop', 'quit']);
    });

    it('still quits when stopping the services throws', async () => {
        const { calls, press } = setup(async () => { throw new Error('boom'); });

        press();
        await vi.advanceTimersByTimeAsync(0);

        expect(calls).toEqual(['request', 'stop', 'quit']);
    });
});

describe('stopping all services', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        (ServiceManager as unknown as { instance?: ServiceManager }).instance = undefined;
    });
    afterEach(() => { vi.useRealTimers(); });

    const service = (events: string[], name: string, stop: () => Promise<void> = async () => undefined) => ({
        start: vi.fn(),
        stop: () => { events.push(`stop ${name}`); return stop().then(() => { events.push(`stopped ${name}`); }); },
    });

    it('stops the engine only after the services that use it have saved their work and stopped', async () => {
        const events: string[] = [];
        const manager = ServiceManager.getInstance();
        manager.register('engine', service(events, 'engine'), { stopLast: true });
        manager.register('worker', service(events, 'worker', () => new Promise(resolve => setTimeout(resolve, 2000))));

        const stopping = manager.stopAll();
        await vi.advanceTimersByTimeAsync(2000);

        await expect(stopping).resolves.toEqual([]);
        expect(events).toEqual(['stop worker', 'stopped worker', 'stop engine', 'stopped engine']);
    });

    it('stops the engine anyway when a worker is still waiting for it, so that worker can finish', async () => {
        const events: string[] = [];
        const manager = ServiceManager.getInstance();
        let engineGone: () => void = () => undefined;
        const waiting = new Promise<void>(resolve => { engineGone = resolve; });
        manager.register('engine', service(events, 'engine', async () => { engineGone(); }), { stopLast: true });
        manager.register('worker', service(events, 'worker', () => waiting));

        const stopping = manager.stopAll();
        await vi.advanceTimersByTimeAsync(10_000);

        await expect(stopping).resolves.toEqual([]);
        expect(events.indexOf('stop engine')).toBeLessThan(events.indexOf('stopped worker'));
    });

    it('gives up on a service that never stops, and names it', async () => {
        const manager = ServiceManager.getInstance();
        manager.register('stuck', { start: vi.fn(), stop: () => new Promise<void>(() => undefined) });
        manager.register('fine', { start: vi.fn(), stop: vi.fn() });

        const stopping = manager.stopAll();
        await vi.advanceTimersByTimeAsync(QUIT_DEADLINE_MS - 1000);

        await expect(stopping).resolves.toEqual(['stuck']);
    });

    it('carries on when a service fails to stop', async () => {
        const manager = ServiceManager.getInstance();
        manager.register('broken', { start: vi.fn(), stop: () => { throw new Error('boom'); } });

        await expect(manager.stopAll()).resolves.toEqual([]);
    });
});

describe('one running copy', () => {
    const fakeApp = (locked: boolean) => ({ requestSingleInstanceLock: () => locked, exit: vi.fn(), on: vi.fn() });

    it('ends a second launch at once', () => {
        const app = fakeApp(false);

        expect(claimSingleInstance(app, vi.fn())).toBe(false);
        expect(app.exit).toHaveBeenCalledWith(0);
        expect(app.on).not.toHaveBeenCalled();
    });

    it('shows the running copy when a second launch happens', () => {
        const app = fakeApp(true);
        const show = vi.fn();

        expect(claimSingleInstance(app, show)).toBe(true);
        const [event, handler] = app.on.mock.calls[0];
        handler();

        expect(event).toBe('second-instance');
        expect(show).toHaveBeenCalled();
    });

    const fakeWindow = (state: { minimized?: boolean; destroyed?: boolean } = {}) => ({
        isDestroyed: () => !!state.destroyed, isMinimized: () => !!state.minimized,
        restore: vi.fn(), show: vi.fn(), focus: vi.fn(),
    });

    it('brings a minimised window back to the front', () => {
        const window = fakeWindow({ minimized: true });
        const create = vi.fn();

        showRunningWindow(window, true, create);

        expect([window.restore, window.show, window.focus].every(f => f.mock.calls.length === 1)).toBe(true);
        expect(create).not.toHaveBeenCalled();
    });

    it('opens a window when none is left, but not while the app is still starting', () => {
        const create = vi.fn();

        showRunningWindow(null, false, create);
        expect(create).not.toHaveBeenCalled();
        showRunningWindow(fakeWindow({ destroyed: true }), true, create);

        expect(create).toHaveBeenCalledTimes(1);
    });
});
