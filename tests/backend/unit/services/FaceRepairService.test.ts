import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../../../electron/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import { FaceRepairService, type FaceRepairDeps } from '../../../../electron/core/services/FaceRepairService';
import type { RepairPhoto } from '../../../../electron/data/repositories/EmbeddingRepairRepository';

const box = { x: 0, y: 0, width: 10, height: 10 };
const photo: RepairPhoto = { photoId: 3, filePath: 'a.jpg', orientation: 1, faces: [{ id: 1, box }, { id: 2, box }] };

function makeDeps() {
    const flags = new Map<string, string>();
    const world = { now: 1_000_000, busy: false, queue: [photo] as RepairPhoto[], people: [] as number[], stale: false, regrouped: false };
    const deps = {
        counts: vi.fn(() => ({ waiting: world.queue.length * 2, skipped: 0 })),
        nextPhoto: vi.fn(() => world.queue[0] ?? null),
        save: vi.fn(() => { world.queue.shift(); world.stale = true; }),
        clearSkips: vi.fn(),
        pendingPeople: vi.fn(() => [...world.people]),
        clearPendingPerson: vi.fn((id: number) => { world.people = world.people.filter(p => p !== id); }),
        recalculatePerson: vi.fn(async () => undefined),
        isIndexStale: vi.fn(() => world.stale),
        clearIndexStale: vi.fn(() => { world.stale = false; }),
        rebuildIndex: vi.fn(async () => true),
        isRegrouped: vi.fn(() => world.regrouped),
        regroup: vi.fn(() => { world.regrouped = true; return 3; }),
        clearRegrouped: vi.fn(() => { world.regrouped = false; }),
        reembed: vi.fn(async () => ({ success: true, faces: [{ faceId: 1, descriptor: [1] }, { faceId: 2, descriptor: null }] })),
        fileExists: vi.fn(async () => true),
        isBusy: vi.fn(() => world.busy),
        backup: vi.fn(async () => undefined),
        readFlag: vi.fn((key: string) => flags.get(key) ?? null),
        writeFlag: vi.fn((key: string, value: string) => { flags.set(key, value); }),
        now: vi.fn(() => world.now),
    } satisfies FaceRepairDeps;
    return { deps, world };
}

describe('FaceRepairService', () => {
    let deps: ReturnType<typeof makeDeps>['deps'];
    let world: ReturnType<typeof makeDeps>['world'];
    let service: FaceRepairService;

    beforeEach(() => {
        ({ deps, world } = makeDeps());
        service = new FaceRepairService(deps);
    });

    it('does nothing until the user starts it', async () => {
        await service.step();

        expect(deps.reembed).not.toHaveBeenCalled();
        expect(service.getStatus().state).toBe('off');
    });

    it('backs the library up before it is switched on', async () => {
        expect(await service.startRepair()).toEqual({ success: true });

        expect(deps.backup).toHaveBeenCalled();
        expect(service.getStatus().state).toBe('running');
    });

    it('offers the faces it set aside again only once no others are left, so a resumed repair moves on', async () => {
        await service.startRepair();
        expect(deps.clearSkips).not.toHaveBeenCalled();

        service.pauseRepair();
        world.queue = [];
        await service.startRepair();

        expect(deps.clearSkips).toHaveBeenCalledTimes(1);
    });

    it('pauses and says why when photo after photo gives no face, as a broken engine would', async () => {
        world.queue = Array.from({ length: 20 }, (_, index) => ({ ...photo, photoId: index }));
        deps.reembed.mockResolvedValue({ success: true, faces: [] });
        await service.startRepair();

        for (let i = 0; i < 12; i++) await service.step();

        expect(deps.reembed).toHaveBeenCalledTimes(8);
        expect(service.getStatus()).toMatchObject({ state: 'off', error: expect.stringContaining('8 photos in a row') });
    });

    it('keeps going when a photo without a face is followed by ones that give faces', async () => {
        world.queue = Array.from({ length: 20 }, (_, index) => ({ ...photo, photoId: index }));
        await service.startRepair();

        for (let i = 0; i < 20; i++) {
            deps.reembed.mockResolvedValueOnce(i % 5 === 4
                ? { success: true, faces: [{ faceId: 1, descriptor: [1] }] }
                : { success: true, faces: [] });
            await service.step();
        }

        expect(deps.reembed).toHaveBeenCalledTimes(20);
        expect(service.getStatus().error).toBeNull();
    });

    it('does not take missing files for a broken engine', async () => {
        world.queue = Array.from({ length: 12 }, (_, index) => ({ ...photo, photoId: index }));
        deps.fileExists.mockResolvedValue(false);
        await service.startRepair();

        for (let i = 0; i < 12; i++) await service.step();

        expect(deps.save).toHaveBeenCalledTimes(12);
        expect(service.getStatus().error).toBeNull();
    });

    it('makes one backup for the whole repair, however often it is paused', async () => {
        world.queue = [photo, { ...photo, photoId: 4 }];
        await service.startRepair();
        await service.step();
        service.pauseRepair();

        await service.startRepair();

        expect(deps.backup).toHaveBeenCalledTimes(1);
    });

    it('makes a new backup for a repair started after one has finished', async () => {
        await service.startRepair();
        await service.step();
        await service.step(); // finished

        await service.startRepair();

        expect(deps.backup).toHaveBeenCalledTimes(2);
    });

    it('stays off when the backup fails, and says why', async () => {
        deps.backup.mockRejectedValue(new Error('Not enough free disk space'));

        const result = await service.startRepair();

        expect(result).toEqual({ success: false, error: 'Could not start: Not enough free disk space' });
        expect(service.getStatus()).toMatchObject({ state: 'off', error: 'Could not start: Not enough free disk space' });
    });

    it('saves the new descriptions of a photo and sets aside the faces not found', async () => {
        await service.startRepair();

        await service.step();

        expect(deps.reembed).toHaveBeenCalledWith(photo);
        expect(deps.save).toHaveBeenCalledWith([{ faceId: 1, descriptor: [1] }], [2]);
        expect(service.getStatus().done).toBe(2);
    });

    it('sets all faces of a photo aside when its file cannot be reached', async () => {
        deps.fileExists.mockResolvedValue(false);
        await service.startRepair();

        await service.step();

        expect(deps.reembed).not.toHaveBeenCalled();
        expect(deps.save).toHaveBeenCalledWith([], [1, 2]);
    });

    it('sets them aside too when the picture cannot be loaded', async () => {
        deps.reembed.mockResolvedValue({ success: false, error: 'image_load_failed', faces: [] });
        await service.startRepair();

        await service.step();

        expect(deps.save).toHaveBeenCalledWith([], [1, 2]);
    });

    it('holds nothing against a photo when the engine cannot work, and tries again after a minute', async () => {
        deps.reembed.mockRejectedValue(new Error('CUDA out of memory'));
        await service.startRepair();

        for (let attempt = 0; attempt < 4; attempt++) {
            await service.step();
            expect(service.getStatus().state).toBe('retrying');
            world.now += 60_000;
        }

        expect(deps.save).not.toHaveBeenCalled();
        expect(deps.reembed).toHaveBeenCalledTimes(4);
    });

    it('does not ask the engine again before the wait is over', async () => {
        deps.reembed.mockRejectedValue(new Error('timed out'));
        await service.startRepair();
        await service.step();

        world.now += 59_000;
        await service.step();

        expect(deps.reembed).toHaveBeenCalledTimes(1);
    });

    it('sets a photo aside after it has failed three times', async () => {
        deps.reembed.mockRejectedValue(new Error('bad picture'));
        await service.startRepair();

        for (let attempt = 0; attempt < 3; attempt++) {
            await service.step();
            world.now += 60_000;
        }

        expect(deps.save).toHaveBeenCalledWith([], [1, 2]);
    });

    it('waits while a scan is running', async () => {
        await service.startRepair();
        world.busy = true;

        await service.step();

        expect(deps.reembed).not.toHaveBeenCalled();
        expect(service.getStatus().state).toBe('waiting');
    });

    it("brings the affected people's averages up to date", async () => {
        world.people = [5, 6];

        await service.step(); // even while off: an earlier run may have stopped before doing it

        expect(deps.recalculatePerson.mock.calls).toEqual([[5], [6]]);
        expect(world.people).toEqual([]);
    });

    it('switches itself off and rebuilds the search index when nothing is left', async () => {
        await service.startRepair();
        await service.step();

        await service.step();

        expect(deps.rebuildIndex).toHaveBeenCalledTimes(1);
        expect(world.stale).toBe(false);
        expect(service.getStatus().state).toBe('off');
    });

    it('sends the faces left on their own back to grouping once it has finished, and only once', async () => {
        await service.startRepair();
        for (let i = 0; i < 5; i++) await service.step();

        expect(deps.regroup).toHaveBeenCalledTimes(1);
        await new FaceRepairService(deps).step(); // the app started again
        expect(deps.regroup).toHaveBeenCalledTimes(1);
    });

    it('does the same for a repair that an earlier version finished', async () => {
        deps.writeFlag('face_repair', 'off');
        world.queue = [];

        await service.step();

        expect(deps.regroup).toHaveBeenCalledTimes(1);
    });

    it('leaves grouping alone while faces are still waiting', async () => {
        world.queue = [photo, { ...photo, photoId: 4 }];
        await service.startRepair();
        await service.step();
        service.pauseRepair();

        await service.step();

        expect(deps.regroup).not.toHaveBeenCalled();
    });

    it('leaves grouping alone in a library where no repair has run', async () => {
        world.queue = [];

        await service.step();

        expect(deps.regroup).not.toHaveBeenCalled();
    });

    it('groups again after a later run, such as one that tries the unread faces again', async () => {
        await service.startRepair();
        for (let i = 0; i < 3; i++) await service.step();
        world.queue = [photo];

        await service.startRepair();
        for (let i = 0; i < 3; i++) await service.step();

        expect(deps.regroup).toHaveBeenCalledTimes(2);
    });

    it('rebuilds the search index when it is paused', async () => {
        world.queue = [photo, { ...photo, photoId: 4 }];
        await service.startRepair();
        await service.step();

        service.pauseRepair();
        await service.step();

        expect(deps.reembed).toHaveBeenCalledTimes(1);
        expect(deps.rebuildIndex).toHaveBeenCalledTimes(1);
    });

    it('keeps the index marked out of date when the rebuild fails', async () => {
        deps.rebuildIndex.mockResolvedValue(false);
        world.stale = true;

        await service.step();

        expect(world.stale).toBe(true);
    });

    it('estimates the time left from the photos done so far', async () => {
        world.queue = Array.from({ length: 10 }, (_, index) => ({ ...photo, photoId: index }));
        await service.startRepair();
        for (let i = 0; i < 4; i++) {
            await service.step();
            world.now += 4_000; // two faces every four seconds
        }

        expect(service.getStatus()).toMatchObject({ waiting: 12, done: 8, secondsLeft: 24 });
    });
});
