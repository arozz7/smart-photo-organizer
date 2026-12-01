/** Quitting must never wait on a background service that is only waiting itself. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('electron', () => ({ app: { getPath: () => '' }, BrowserWindow: { getAllWindows: () => [] } }));
vi.mock('../../../../electron/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock('../../../../electron/db', () => ({ getDB: vi.fn() }));
vi.mock('../../../../electron/store', () => ({ getAISettings: () => ({}) }));
vi.mock('../../../../electron/core/services/ConfigService', () => ({ ConfigService: { getAdvancedFaceSettings: () => ({}) } }));
vi.mock('../../../../electron/core/services/FaceService', () => ({ FaceService: {} }));
vi.mock('../../../../electron/core/services/ContextualMatchingService', () => ({
    ContextualMatchingService: { batchPropagateForLibrary: () => ({ disabled: true }) },
}));
vi.mock('../../../../electron/infrastructure/PythonAIProvider', () => ({ pythonProvider: {} }));
vi.mock('../../../../electron/data/repositories/FaceRepository', () => ({
    FaceRepository: {
        getFacesNeedingBucketingCount: () => 0,
        getSuspectFaces: () => [],
        countSuspectFaces: () => 0,
        getOrphanedFaces: () => [],
    },
}));
vi.mock('../../../../electron/data/repositories/PersonRepository', () => ({ PersonRepository: {} }));
vi.mock('../../../../electron/data/repositories/BucketRepository', () => ({
    BucketRepository: { countFacesAwaitingGrouping: () => 0 },
}));
vi.mock('../../../../electron/data/repositories/DuplicateGroupRepository', () => ({ DuplicateGroupRepository: {} }));
vi.mock('../../../../electron/data/repositories/PhotoRepository', () => ({
    PhotoRepository: { getPhotosNeedingSha256: () => [], getPhotosNeedingPhash: () => [] },
}));
vi.mock('../../../../electron/data/repositories/AppStateRepository', () => ({
    AppStateRepository: {
        isShutdownRequested: () => false,
        isScanActive: () => false,
        isAIProcessingActive: () => false,
        isRecheckActive: () => false,
        isBucketingDirty: () => false,
        getGroupingRunDone: () => 0,
        isDuplicateCheckDirty: () => false,
        hasCompletedDuplicateCheck: () => true,
    },
}));

import { BackgroundBucketingService } from '../../../../electron/core/services/BackgroundBucketingService';
import { BackgroundPropagationService } from '../../../../electron/core/services/BackgroundPropagationService';
import { BackgroundDuplicateCheckerService } from '../../../../electron/core/services/BackgroundDuplicateCheckerService';
import { BackgroundVerificationService } from '../../../../electron/core/services/BackgroundVerificationService';
import type { IService } from '../../../../electron/core/interfaces/IService';

const services: [string, () => IService][] = [
    ['grouping', () => new BackgroundBucketingService({} as never)],
    ['propagation', () => new BackgroundPropagationService()],
    ['duplicate check', () => new BackgroundDuplicateCheckerService({} as never)],
    ['face check', () => new BackgroundVerificationService()],
];

/** Whether stop() resolves without any time passing. */
async function stopsAtOnce(service: IService): Promise<boolean> {
    let stopped = false;
    void Promise.resolve(service.stop()).then(() => { stopped = true; });
    await vi.advanceTimersByTimeAsync(0);
    return stopped;
}

describe.each(services)('stopping the %s service', (_name, create) => {
    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });

    it('resolves at once when the app quits before its first run', async () => {
        const service = create();
        void service.start();

        expect(await stopsAtOnce(service)).toBe(true);
    });

    it('resolves at once while it is waiting between two runs', async () => {
        const service = create();
        void service.start();
        await vi.advanceTimersByTimeAsync(45_000);

        expect(await stopsAtOnce(service)).toBe(true);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('can be started again after it was stopped', async () => {
        const service = create();
        void service.start();
        await stopsAtOnce(service);

        void service.start();

        expect(vi.getTimerCount()).toBeGreaterThan(0);
        await stopsAtOnce(service);
    });
});
