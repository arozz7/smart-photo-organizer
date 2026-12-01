import { describe, it, expect, beforeEach } from 'vitest';
import { UnscannedScanService, UNSCANNED_BATCH, type UnscannedScanDeps } from '../../../../electron/core/services/UnscannedScanService';

/** A library of never-scanned photos; `offline` ids point at files that cannot be reached. */
function makeWorld(count: number, offline: number[] = []) {
    const ids = Array.from({ length: count }, (_, i) => i + 1);
    const flags = new Map<string, string>();
    const deps: UnscannedScanDeps = {
        total: () => ids.length + 10,
        neverScanned: () => ({ waiting: ids.length, missing: 2 }),
        countFailed: () => 3,
        page: (afterId, limit) => ids.filter(id => id > afterId).slice(0, limit).map(id => ({ id, file_path: `p${id}.jpg` })),
        among: wanted => wanted.filter(id => ids.includes(id)),
        fileExists: async path => !offline.includes(Number(path.slice(1, -4))),
        readFlag: key => flags.get(key) ?? null,
        writeFlag: (key, value) => { flags.set(key, value); },
    };
    return { deps, flags };
}

describe('UnscannedScanService', () => {
    let service: UnscannedScanService;
    let world: ReturnType<typeof makeWorld>;
    const start = (count: number, offline: number[] = []) => {
        world = makeWorld(count, offline);
        service = new UnscannedScanService(world.deps);
    };
    const nextIds = async (queued: number[] = []) => (await service.nextBatch(queued)).map(p => p.id);

    beforeEach(() => start(1200));

    it('is off until switched on, and hands out nothing while off', async () => {
        expect(service.getStatus()).toMatchObject({ enabled: false, waiting: 1200, unreachable: 0 });
        expect(await nextIds()).toEqual([]);
    });

    it('splits the whole library into scanned, waiting, failed and not found', () => {
        expect(service.getStatus()).toMatchObject({ scanned: 5, waiting: 1200, failed: 3, missing: 2 });
    });

    it('remembers the switch for the next start', () => {
        service.setEnabled(true);

        expect(new UnscannedScanService(world.deps).getStatus().enabled).toBe(true);
    });

    it('hands out the photos a batch at a time, each once', async () => {
        service.setEnabled(true);

        const first = await nextIds();
        const second = await nextIds();
        const third = await nextIds();

        expect(first).toHaveLength(UNSCANNED_BATCH);
        expect(second[0]).toBe(UNSCANNED_BATCH + 1);
        expect(third).toHaveLength(200);
        expect(await nextIds()).toEqual([]);
    });

    it('leaves out photos already in the queue', async () => {
        start(5);
        service.setEnabled(true);

        expect(await nextIds([1, 3])).toEqual([2, 4, 5]);
    });

    it('does not hand out a photo whose file cannot be reached, and says how many there were', async () => {
        start(4, [2, 3]);
        service.setEnabled(true);

        expect(await nextIds()).toEqual([1, 4]);
        expect(service.getStatus().unreachable).toBe(2);
    });

    it('looks past a whole batch of unreachable files', async () => {
        start(UNSCANNED_BATCH + 2, Array.from({ length: UNSCANNED_BATCH }, (_, i) => i + 1));
        service.setEnabled(true);

        expect(await nextIds()).toEqual([UNSCANNED_BATCH + 1, UNSCANNED_BATCH + 2]);
    });

    it('starts over when switched off and on again', async () => {
        start(3);
        service.setEnabled(true);
        await nextIds();

        service.setEnabled(false);
        service.setEnabled(true);

        expect(await nextIds()).toEqual([1, 2, 3]);
    });

    it('does not hand out the same photos to two requests at once', async () => {
        start(3);
        service.setEnabled(true);

        const [first, second] = await Promise.all([nextIds(), nextIds()]);

        expect([first, second]).toEqual([[1, 2, 3], []]);
    });

    it('hands out nothing when switched off while it was looking', async () => {
        start(3);
        service.setEnabled(true);

        const looking = nextIds();
        service.setEnabled(false);

        expect(await looking).toEqual([]);
    });

    it('passes on which photos were never scanned', () => {
        start(3);

        expect(service.neverScannedAmong([2, 9])).toEqual([2]);
    });
});
