import { describe, it, expect, vi } from 'vitest';
import { RemovedFaceRestoreService, type RestoreDeps } from '../../../../electron/core/services/RemovedFaceRestoreService';

function setup(extra: Partial<RestoreDeps> = {}) {
    const order: string[] = [];
    const deps: RestoreDeps = {
        restore: vi.fn(() => { order.push('delete'); return { deleted: 3, photos: [{ photoId: 1, filePath: 'a.jpg' }, { photoId: 2, filePath: 'b.jpg' }] }; }),
        scanPhoto: vi.fn(async (photoId: number) => { order.push(`scan ${photoId}`); }),
        ...extra,
    };
    return { deps, order, service: new RemovedFaceRestoreService(deps) };
}

describe('RemovedFaceRestoreService', () => {
    it('deletes the removed faces first, then scans each photo once so the faces are found again', async () => {
        const { service, order } = setup();

        const answer = await service.restore([1, 2, 3]);
        await service.finished();

        expect(answer).toEqual({ restored: 3, photos: 2 });
        expect(order).toEqual(['delete', 'scan 1', 'scan 2']);
    });

    it('answers at once and scans in the background, one photo after the other', async () => {
        let release: () => void = () => undefined;
        const running: number[] = [];
        let concurrent = 0;
        let maxConcurrent = 0;
        const { service } = setup({
            scanPhoto: async (photoId: number) => {
                running.push(photoId);
                concurrent++;
                maxConcurrent = Math.max(maxConcurrent, concurrent);
                await new Promise<void>(resolve => { release = resolve; });
                concurrent--;
            },
        });

        const answer = await service.restore([1]);
        expect(answer.photos).toBe(2);
        await vi.waitFor(() => expect(running).toEqual([1]));
        release();
        await vi.waitFor(() => expect(running).toEqual([1, 2]));
        release();
        await service.finished();

        expect(maxConcurrent).toBe(1);
    });

    it('goes on with the other photos when one scan fails, and still answers', async () => {
        const scanned: number[] = [];
        const { service } = setup({
            scanPhoto: async (photoId: number) => { scanned.push(photoId); if (photoId === 1) throw new Error('file missing'); },
        });

        const answer = await service.restore([1, 2, 3]);
        await service.finished();

        expect(answer.restored).toBe(3);
        expect(scanned).toEqual([1, 2]);
    });

    it('does nothing when no removed face is among the ids', async () => {
        const { service, deps } = setup({ restore: vi.fn(() => ({ deleted: 0, photos: [] })) });

        const answer = await service.restore([5]);

        expect(answer).toEqual({ restored: 0, photos: 0 });
        expect(deps.scanPhoto).not.toHaveBeenCalled();
    });
});
