import { describe, it, expect } from 'vitest';
import { timeHandlers, SLOW_HANDLER_MS } from '../../../electron/utils/slowHandlerLog';

type Handler = (event: unknown, ...args: unknown[]) => unknown;

function setup(startAt = 0) {
    let time = startAt;
    const registered = new Map<string, Handler>();
    const reports: string[] = [];
    const host = { handle: (channel: string, handler: Handler) => void registered.set(channel, handler) };
    timeHandlers(host, { now: () => time, report: text => reports.push(text) });
    return { host, registered, reports, advance: (ms: number) => { time += ms; } };
}

describe('timeHandlers', () => {
    it('passes the answer through and reports nothing for a quick handler', async () => {
        const { host, registered, reports } = setup();
        host.handle('quick', () => 42);

        expect(await registered.get('quick')!({})).toBe(42);
        expect(reports).toEqual([]);
    });

    it('names the channel and the time when a handler takes the threshold or longer', async () => {
        const { host, registered, reports, advance } = setup();
        host.handle('db:getPeople', async () => { advance(SLOW_HANDLER_MS + 50); return 'ok'; });

        expect(await registered.get('db:getPeople')!({})).toBe('ok');
        expect(reports).toEqual([`[Slow] db:getPeople took ${SLOW_HANDLER_MS + 50} ms`]);
    });

    it('also reports a handler that fails, and keeps the failure', async () => {
        const { host, registered, reports, advance } = setup();
        host.handle('bad', () => { advance(SLOW_HANDLER_MS); throw new Error('boom'); });

        await expect(Promise.resolve().then(() => registered.get('bad')!({}))).rejects.toThrow('boom');
        expect(reports).toHaveLength(1);
    });

    it('hands the arguments on unchanged', async () => {
        const { host, registered } = setup();
        host.handle('echo', (_event, a, b) => [a, b]);

        expect(await registered.get('echo')!({}, 1, 'x')).toEqual([1, 'x']);
    });
});
