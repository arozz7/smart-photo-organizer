import { describe, it, expect, vi } from 'vitest';
import { BackgroundWorkService, type JobSource } from '../../../../../electron/core/services/backgroundWork/BackgroundWorkService';
import type { JobFacts } from '../../../../../electron/core/services/backgroundWork/jobStatus';

const facts = (id: string, over: Partial<JobFacts> = {}): JobFacts => ({
    id, label: id, enabled: true, remaining: 5, blocker: null, unableReason: null, lastProblem: null, setAside: null, controls: [], ...over,
});
const source = (id: string, read: () => JobFacts | Promise<JobFacts>): JobSource => ({ id, label: id, read });

describe('BackgroundWorkService', () => {
    it('reports every job in the order the sources were given', async () => {
        const service = new BackgroundWorkService([source('a', () => facts('a')), source('b', () => facts('b', { remaining: 0 }))]);

        const jobs = await service.getWork();

        expect(jobs.map(job => [job.id, job.state])).toEqual([['a', 'running'], ['b', 'nothing-to-do']]);
    });

    it('shows a job whose status cannot be read as unreadable, and still reports the others', async () => {
        const warn = vi.fn();
        const service = new BackgroundWorkService([
            source('a', () => { throw new Error('The database connection is not open'); }),
            source('b', () => facts('b')),
        ], { timeoutMs: 1000, warn });

        const jobs = await service.getWork();

        expect(jobs[0]).toMatchObject({ id: 'a', state: 'cannot-run', remaining: null });
        expect(jobs[1].state).toBe('running');
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it('does not let a slow job hold the others up', async () => {
        const never = source('slow', () => new Promise<JobFacts>(() => {}));
        const service = new BackgroundWorkService([never, source('b', () => facts('b'))], { timeoutMs: 5, warn: vi.fn() });

        const jobs = await service.getWork();

        expect(jobs[0]).toMatchObject({ id: 'slow', state: 'cannot-run' });
        expect(jobs[1].state).toBe('running');
    });

    it('reads the jobs at the same time, not one after the other', async () => {
        const order: string[] = [];
        const make = (id: string) => source(id, async () => { order.push(`start ${id}`); await Promise.resolve(); order.push(`end ${id}`); return facts(id); });
        const service = new BackgroundWorkService([make('a'), make('b')]);

        await service.getWork();

        expect(order.slice(0, 2)).toEqual(['start a', 'start b']);
    });

    it('warns, naming the slowest job, when a request takes long on the thread that serves the window', async () => {
        let now = 0;
        const warn = vi.fn();
        const slow = source('slow-count', () => { now += 900; return facts('slow-count'); });
        const service = new BackgroundWorkService([source('quick', () => facts('quick')), slow], { warn, now: () => now });

        await service.getWork();

        expect(warn).toHaveBeenCalledWith(expect.stringContaining('900 ms'));
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('slow-count'));
    });

    it('does not warn when the request is quick', async () => {
        const warn = vi.fn();
        await new BackgroundWorkService([source('a', () => facts('a'))], { warn, now: () => 0 }).getWork();

        expect(warn).not.toHaveBeenCalled();
    });

    it('works with no jobs at all', async () => {
        expect(await new BackgroundWorkService([]).getWork()).toEqual([]);
    });
});
