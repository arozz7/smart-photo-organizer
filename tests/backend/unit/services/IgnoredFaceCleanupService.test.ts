import { describe, it, expect, vi } from 'vitest';
import { IgnoredFaceCleanupService, CLEANUP_BATCH_SIZE, type CleanupDeps, type CleanupSource } from '../../../../electron/core/services/IgnoredFaceCleanupService';

interface FakeFace { id: number; source: CleanupSource; person?: boolean }

/** An in-memory library: ignored faces with a source; faces of a person are refused by remove, as in the real repository. */
function fakeDeps(faces: FakeFace[], extra: Partial<CleanupDeps> = {}) {
    const left = [...faces];
    const order: string[] = [];
    const deps: CleanupDeps = {
        counts: () => ({ user: left.filter(f => f.source === 'user').length, background: left.filter(f => f.source === 'background_verification').length }),
        nextIds: (sources, afterId, limit) => left.filter(f => sources.includes(f.source) && f.id > afterId).sort((a, b) => a.id - b.id).slice(0, limit).map(f => f.id),
        remove: ids => {
            order.push(`remove ${ids.length}`);
            let removed = 0;
            let refused = 0;
            for (const id of ids) {
                const index = left.findIndex(f => f.id === id);
                if (left[index].person) { refused++; continue; }
                left.splice(index, 1);
                removed++;
            }
            return { removed, refused };
        },
        backup: vi.fn(async () => { order.push('backup'); return 'backup.db'; }),
        isRecheckActive: () => false,
        yieldToApp: async () => undefined,
        ...extra,
    };
    return { deps, left, order };
}

const faces = (count: number, source: CleanupSource = 'user', from = 1): FakeFace[] => Array.from({ length: count }, (_, i) => ({ id: from + i, source }));

describe('IgnoredFaceCleanupService', () => {
    it('previews how many ignored faces each source holds', () => {
        const { deps } = fakeDeps([...faces(3, 'user'), ...faces(2, 'background_verification', 10)]);

        expect(new IgnoredFaceCleanupService(deps).preview()).toEqual({ user: 3, background: 2 });
    });

    it('makes the backup first, then removes only the chosen source', async () => {
        const { deps, left, order } = fakeDeps([...faces(3, 'user'), ...faces(2, 'background_verification', 10)]);
        const service = new IgnoredFaceCleanupService(deps);

        const status = await service.run(['background_verification']);

        expect(order[0]).toBe('backup');
        expect(status).toMatchObject({ state: 'done', total: 2, removed: 2, refused: 0 });
        expect(left.map(f => f.id)).toEqual([1, 2, 3]);
    });

    it('works in batches, so a large library is not removed in one go', async () => {
        const { deps, order } = fakeDeps(faces(CLEANUP_BATCH_SIZE * 2 + 5));

        const status = await new IgnoredFaceCleanupService(deps).run(['user']);

        expect(order.filter(o => o.startsWith('remove'))).toEqual([`remove ${CLEANUP_BATCH_SIZE}`, `remove ${CLEANUP_BATCH_SIZE}`, 'remove 5']);
        expect(status.removed).toBe(CLEANUP_BATCH_SIZE * 2 + 5);
    });

    it('removes nothing when the backup fails, and says why', async () => {
        const { deps, left } = fakeDeps(faces(3), { backup: async () => { throw new Error('Not enough free disk space'); } });

        const status = await new IgnoredFaceCleanupService(deps).run(['user']);

        expect(status).toMatchObject({ state: 'error', removed: 0 });
        expect(status.error).toContain('Not enough free disk space');
        expect(left).toHaveLength(3);
    });

    it('refuses to start while the re-check of ignored faces runs, and makes no backup', async () => {
        const { deps, left } = fakeDeps(faces(3), { isRecheckActive: () => true });

        const status = await new IgnoredFaceCleanupService(deps).run(['user']);

        expect(status.state).toBe('error');
        expect(status.error).toMatch(/re-check/i);
        expect(deps.backup).not.toHaveBeenCalled();
        expect(left).toHaveLength(3);
    });

    it('refuses when no source is chosen', async () => {
        const { deps } = fakeDeps(faces(3));

        const status = await new IgnoredFaceCleanupService(deps).run([]);

        expect(status.state).toBe('error');
        expect(deps.backup).not.toHaveBeenCalled();
    });

    it('can be stopped between batches; what was removed stays removed', async () => {
        const { deps, left } = fakeDeps(faces(CLEANUP_BATCH_SIZE * 3));
        const service = new IgnoredFaceCleanupService({ ...deps, yieldToApp: async () => service.stop() });

        const status = await service.run(['user']);

        expect(status.state).toBe('stopped');
        expect(status.removed).toBe(CLEANUP_BATCH_SIZE);
        expect(left).toHaveLength(CLEANUP_BATCH_SIZE * 2);
    });

    it('does not run twice at once', async () => {
        let release: () => void = () => undefined;
        const { deps } = fakeDeps(faces(3), { backup: () => new Promise<string>(resolve => { release = () => resolve('b.db'); }) });
        const service = new IgnoredFaceCleanupService(deps);

        const first = service.run(['user']);
        const second = await service.run(['user']);
        release();
        await first;

        expect(second.error).toMatch(/already/i);
    });

    it('counts faces it is not allowed to remove and carries on with the rest', async () => {
        const { deps, left } = fakeDeps([{ id: 1, source: 'user', person: true }, { id: 2, source: 'user' }]);

        const status = await new IgnoredFaceCleanupService(deps).run(['user']);

        expect(status).toMatchObject({ state: 'done', removed: 1, refused: 1 });
        expect(left.map(f => f.id)).toEqual([1]);
    });

    it('reports progress while it runs', async () => {
        const seen: string[] = [];
        const { deps } = fakeDeps(faces(3));
        const service = new IgnoredFaceCleanupService({ ...deps, yieldToApp: async () => { seen.push(service.status().state); } });

        await service.run(['user']);

        expect(seen).toContain('removing');
        expect(service.status().state).toBe('done');
    });

    it('is running only while it runs', async () => {
        const { deps } = fakeDeps(faces(2));
        const service = new IgnoredFaceCleanupService(deps);
        expect(service.isRunning()).toBe(false);

        await service.run(['user']);

        expect(service.isRunning()).toBe(false);
    });
});
