
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BackgroundBucketingService } from '../../../../electron/core/services/BackgroundBucketingService';
import { PythonAIProvider } from '../../../../electron/infrastructure/PythonAIProvider';
import { FaceService } from '../../../../electron/core/services/FaceService';
import { FaceRepository } from '../../../../electron/data/repositories/FaceRepository';
import { PersonRepository } from '../../../../electron/data/repositories/PersonRepository';
import { BucketRepository } from '../../../../electron/data/repositories/BucketRepository';
import { AppStateRepository } from '../../../../electron/data/repositories/AppStateRepository';
import { getAISettings } from '../../../../electron/store';
import { RequestNotAnswered } from '../../../../electron/core/interfaces/RequestNotAnswered';

// Mocks
vi.mock('electron', () => ({
    app: {
        getPath: vi.fn(() => 'C:\\tmp')
    }
}));
vi.mock('../../../../electron/infrastructure/PythonAIProvider');
vi.mock('../../../../electron/core/services/FaceService');
vi.mock('../../../../electron/data/repositories/FaceRepository');
vi.mock('../../../../electron/data/repositories/PersonRepository');
vi.mock('../../../../electron/data/repositories/BucketRepository');
vi.mock('../../../../electron/data/repositories/AppStateRepository');
vi.mock('../../../../electron/store');
const transaction = vi.hoisted(() => ({ depth: 0 }));
vi.mock('../../../../electron/db', () => ({
    getDB: () => ({
        transaction: (work: () => unknown) => () => {
            transaction.depth++;
            try { return work(); } finally { transaction.depth--; }
        },
    }),
}));
vi.mock('../../../../electron/logger', () => ({
    default: { info: vi.fn(), error: vi.fn(), warn: vi.fn() }
}));

describe('BackgroundBucketingService', () => {
    let service: BackgroundBucketingService;
    let mockAiProvider: any;

    beforeEach(() => {
        vi.clearAllMocks();
        mockAiProvider = new PythonAIProvider();
        service = new BackgroundBucketingService(mockAiProvider);

        // Default settings
        (getAISettings as any).mockReturnValue({ faceSimilarityThreshold: 0.6 });
        // Default candidates
        (PersonRepository.getPeopleWithDescriptors as any).mockReturnValue([]);
    });

    it('should auto-assign suggestion matches directly (Phase 40)', async () => {
        // Arrange
        const faces = [
            { id: 1, descriptor: Buffer.alloc(128 * 4), pose_yaw: 0, entity_type: 'human' }
        ];
        (FaceRepository.getFacesNeedingBucketing as any).mockReturnValue(faces);

        // Mock Pass 1 Match
        vi.spyOn(FaceService, 'matchAgainstCentroids')
            .mockReturnValue({ personId: 10, distance: 0.1, similarity: 0.9, matchType: 'centroid', personName: 'P10' } as any);

        // Act
        await (service as any).processNextBatch();

        // Assert
        // Should NOT create a bucket for suggestion
        expect(BucketRepository.createBucket).not.toHaveBeenCalledWith(expect.objectContaining({
            bucketType: 'suggestion'
        }));

        // Should call assignFacesToPerson directly
        // Note: is_confirmed = false for centroid protection
        expect(FaceRepository.assignFacesToPerson).toHaveBeenCalledWith([1], 10, expect.objectContaining({
            assignment_source: 'auto_suggestion',
            is_confirmed: false
        }));

        // Should NOT call assignToBucket
        expect(FaceRepository.assignToBucket).not.toHaveBeenCalled();
    });

    it('never matches a face turned away from the camera to a person (it goes to discovery instead)', async () => {
        const faces = [
            { id: 1, descriptor: Buffer.alloc(128 * 4), pose_yaw: 85, entity_type: 'human' },
            { id: 2, descriptor: Buffer.alloc(128 * 4), pose_yaw: null, entity_type: 'human' },
        ];
        (FaceRepository.getFacesNeedingBucketing as any).mockReturnValue(faces);
        const matchSpy = vi.spyOn(FaceService, 'matchAgainstCentroids')
            .mockReturnValue({ personId: 10, distance: 0.1, similarity: 0.9, matchType: 'centroid', personName: 'P10' } as any);
        mockAiProvider.clusterFaces.mockResolvedValue({ clusters: [], singles: [1, 2] });

        await (service as any).processNextBatch();

        expect(matchSpy).not.toHaveBeenCalled();
        expect(FaceRepository.assignFacesToPerson).not.toHaveBeenCalled();
        expect(mockAiProvider.clusterFaces).toHaveBeenCalled();
    });

    it('should process discovery correctly via DBSCAN', async () => {
        // Arrange
        const faces = [
            { id: 1, descriptor: Buffer.alloc(128 * 4), pose_yaw: 0, entity_type: 'human' },
            { id: 2, descriptor: Buffer.alloc(128 * 4), pose_yaw: 0, entity_type: 'human' },
            { id: 3, descriptor: Buffer.alloc(128 * 4), pose_yaw: 0, entity_type: 'human' }
        ];
        (FaceRepository.getFacesNeedingBucketing as any).mockReturnValue(faces);

        // No suggestion matches
        vi.spyOn(FaceService, 'matchAgainstCentroids').mockReturnValue(null);

        // Mock DBSCAN result: Face 1 & 2 -> Cluster 0, Face 3 -> Noise
        mockAiProvider.clusterFaces.mockResolvedValue({
            clusters: [[1, 2]],
            singles: [3]
        });

        (BucketRepository.createBucket as any).mockReturnValue(200);

        // Act
        await (service as any).processNextBatch();

        // Assert
        // Faces 1 & 2 -> Discovery Bucket
        expect(BucketRepository.createBucket).toHaveBeenCalledWith(expect.objectContaining({
            bucketType: 'discovery'
        }));
        expect(FaceRepository.assignToBucket).toHaveBeenCalledWith([1, 2], 200);

        // Face 3 -> Noise handling (setNeedsBucketing false)
        expect(FaceRepository.setNeedsBucketing).toHaveBeenCalledWith([3], false);
    });

    it('should respect update entity_type in matching', async () => {
        // Arrange
        const faces = [
            { id: 1, descriptor: Buffer.alloc(128 * 4), pose_yaw: 0, entity_type: 'cat' }
        ];
        (FaceRepository.getFacesNeedingBucketing as any).mockReturnValue(faces);

        const matchSpy = vi.spyOn(FaceService, 'matchAgainstCentroids').mockReturnValue(null);

        // Act
        await (service as any).processNextBatch();

        // Assert
        expect(matchSpy).toHaveBeenCalledWith(
            expect.any(Array),
            expect.any(Array), // candidates
            expect.any(Number), // threshold
            'cat' // assert 'cat' was passed
        );
    });


    describe('Phase B5: Ignored Face Re-check', () => {
        it('should process ignored faces when re-check is active', async () => {
            // Setup
            (AppStateRepository.isRecheckActive as any).mockReturnValue(true);
            (AppStateRepository.getRecheckOffset as any).mockReturnValue(0);

            const ignoredFaces = [
                { id: 99, descriptor: Buffer.alloc(128 * 4), pose_yaw: 0, entity_type: 'human' }
            ];
            // Mock getIgnoredFacesForBucketing
            (FaceRepository.getIgnoredFacesForBucketing as any).mockReturnValue(ignoredFaces);

            // Mock Match
            vi.spyOn(FaceService, 'matchAgainstCentroids')
                .mockReturnValue({ personId: 5, distance: 0.1, matchType: 'centroid', personName: 'P5' } as any);

            // Mock Bucket Create
            (BucketRepository.createBucket as any).mockReturnValue(500);

            // Act
            // Call private method directly
            const count = await (service as any).processRecheckBatch();

            // Assert
            expect(count).toBe(1);
            expect(AppStateRepository.getRecheckOffset).toHaveBeenCalled();
            expect(FaceRepository.getIgnoredFacesForBucketing).toHaveBeenCalledWith(50, 0);

            // Should NOT create bucket for suggested person
            expect(BucketRepository.createBucket).not.toHaveBeenCalledWith(expect.objectContaining({
                bucketType: 'suggestion'
            }));

            // Should auto-assign ignored face to person (un-ignoring it implicitly by moving it)
            // Note: assignFacesToPerson updates person_id, resets needs_bucketing, and clears is_ignored logic if we updateFacePerson logic is correct
            // But wait, assignFacesToPerson does NOT explicitly set is_ignored=0 in the query I wrote
            // I should verify assignFacesToPerson query in FaceRepository.ts
            // Logic: UPDATE faces SET person_id = ? ...
            // It does NOT touch is_ignored.
            // However, the caller processRecheckBatch just loops.
            // If they are assigned to a person, they are no longer "ignored" in the sense of "person_id IS NULL AND is_ignored=1"
            // Wait, "is_ignored" column might still be 1 unless cleared.
            // FaceRepository.assignFacesToPerson SHOULD probably clear is_ignored=0 just to be safe/clean?
            // The query I wrote:
            // UPDATE faces SET person_id = ?, assignment_source = ?, is_confirmed = ?, bucket_id = NULL, needs_bucketing = 0
            // It does NOT set is_ignored = 0.
            // If is_ignored is 1, they won't show up in "Identified People" lists usually (depends on getAllFaces query).
            // getAllFaces checks (is_ignored = 0).
            // SO: assignFacesToPerson MUST set is_ignored = 0.

            expect(FaceRepository.assignFacesToPerson).toHaveBeenCalledWith([99], 5, expect.objectContaining({
                assignment_source: 'auto_suggestion',
                is_confirmed: false
            }));

            // Should increment offset
            expect(AppStateRepository.setRecheckOffset).toHaveBeenCalledWith(1);
        });

        it('should deactivate re-check when no faces remain', async () => {
            // Setup
            (AppStateRepository.isRecheckActive as any).mockReturnValue(true);
            (AppStateRepository.getRecheckOffset as any).mockReturnValue(100);

            // Empty result
            (FaceRepository.getIgnoredFacesForBucketing as any).mockReturnValue([]);

            // Act
            const count = await (service as any).processRecheckBatch();

            // Assert
            expect(count).toBe(0);
            expect(AppStateRepository.setRecheckActive).toHaveBeenCalledWith(false);
            expect(AppStateRepository.setRecheckOffset).toHaveBeenCalledWith(0);
        });
    });

    describe('grouping that did not happen leaves the faces queued', () => {
        const faces = [1, 2, 3].map(id => ({ id, descriptor: Buffer.alloc(128 * 4), pose_yaw: 0, entity_type: 'human' }));
        const step = () => (service as any).processNextBatch() as Promise<number>;

        beforeEach(() => {
            (FaceRepository.getFacesNeedingBucketing as any).mockReturnValue(faces);
            vi.spyOn(FaceService, 'matchAgainstCentroids').mockReturnValue(null);
            (BucketRepository.createBucket as any).mockReturnValue(200);
        });

        it.each([
            ['the app is closing', new RequestNotAnswered('shutdown')],
            ['the engine stopped', new RequestNotAnswered('exited')],
            ['it timed out', new RequestNotAnswered('timeout')],
            ['the engine reported an error', 'clustering failed'],
        ])('when %s', async (_why, failure) => {
            mockAiProvider.clusterFaces.mockRejectedValue(failure);

            const done = await step();

            expect(done).toBe(0);
            expect(FaceRepository.setNeedsBucketing).not.toHaveBeenCalled();
            expect(BucketRepository.createBucket).not.toHaveBeenCalled();
        });

        it('when the answer holds no groups at all', async () => {
            mockAiProvider.clusterFaces.mockResolvedValue({});

            await step();

            expect(FaceRepository.setNeedsBucketing).not.toHaveBeenCalled();
        });

        it('waits before trying a failed batch again, longer after three failures, then groups it', async () => {
            vi.useFakeTimers();
            mockAiProvider.clusterFaces.mockRejectedValue('clustering failed');
            await step();
            await step();
            expect(mockAiProvider.clusterFaces).toHaveBeenCalledTimes(1);

            for (let attempt = 2; attempt <= 3; attempt++) {
                await vi.advanceTimersByTimeAsync(60_000);
                await step();
            }
            await vi.advanceTimersByTimeAsync(60_000);
            await step();
            expect(mockAiProvider.clusterFaces).toHaveBeenCalledTimes(3);

            mockAiProvider.clusterFaces.mockResolvedValue({ clusters: [[1, 2]], singles: [3] });
            await vi.advanceTimersByTimeAsync(30 * 60_000);
            await step();

            expect(FaceRepository.assignToBucket).toHaveBeenCalledWith([1, 2], 200);
            vi.useRealTimers();
        });

        it('marks every face as handled when the engine answers that none belong together', async () => {
            mockAiProvider.clusterFaces.mockResolvedValue({ clusters: [], singles: [1, 2, 3] });

            await step();

            expect(FaceRepository.setNeedsBucketing).toHaveBeenCalledWith([1, 2, 3], false);
        });
    });

    describe('progress of a grouping run', () => {
        const faces = [1, 2, 3].map(id => ({ id, descriptor: Buffer.alloc(128 * 4), pose_yaw: 0, entity_type: 'human' }));
        const step = () => (service as any).processNextBatch() as Promise<number>;
        let done: number;
        let waiting: number;
        let savedInside: boolean[];

        beforeEach(() => {
            done = 0;
            waiting = 600;
            savedInside = [];
            (AppStateRepository.getGroupingRunDone as any).mockImplementation(() => done);
            (AppStateRepository.setGroupingRunDone as any).mockImplementation((value: number) => {
                done = value;
                savedInside.push(transaction.depth > 0);
            });
            (AppStateRepository.isScanActive as any).mockReturnValue(false);
            (AppStateRepository.isAIProcessingActive as any).mockReturnValue(false);
            (AppStateRepository.isRecheckActive as any).mockReturnValue(false);
            (BucketRepository.countFacesAwaitingGrouping as any).mockImplementation(() => waiting);
            (BucketRepository.createBucket as any).mockReturnValue(200);
            (FaceRepository.getFacesNeedingBucketing as any).mockReturnValue(faces);
            vi.spyOn(FaceService, 'matchAgainstCentroids').mockReturnValue(null);
        });

        it('counts the grouped faces in the same step that saves them', async () => {
            vi.spyOn(FaceService, 'matchAgainstCentroids')
                .mockReturnValueOnce({ personId: 10, distance: 0.1 } as any)
                .mockReturnValue(null);
            mockAiProvider.clusterFaces.mockResolvedValue({ clusters: [[2]], singles: [3] });

            await step();

            expect(done).toBe(3);
            expect(savedInside).toEqual([true, true]);
        });

        it('does not count faces that stay queued', async () => {
            mockAiProvider.clusterFaces.mockRejectedValue('clustering failed');

            await step();

            expect(done).toBe(0);
        });

        it('starts again from zero once nothing is waiting', async () => {
            done = 550;
            mockAiProvider.clusterFaces.mockImplementation(async () => {
                waiting = 0;
                return { clusters: [], singles: [1, 2, 3] };
            });

            await step();

            expect(done).toBe(0);
            expect(service.getStatus().state).toBe('idle');
        });

        it('reports the run, carrying on from the saved count after a restart', () => {
            done = 400;

            expect(service.getStatus()).toMatchObject({ state: 'running', offset: 400, total: 1000, remaining: 600 });
        });

        it('does not stay "running" for faces it finds nothing to do with', async () => {
            waiting = 4; // counted, but never handed out (they have no descriptor)
            (FaceRepository.getFacesNeedingBucketing as any).mockReturnValue([]);

            await step();

            expect(service.getStatus().state).toBe('idle');
            waiting = 9;
            expect(service.getStatus()).toMatchObject({ state: 'running', remaining: 5 });
        });

        it.each([
            ['a folder scan', 'isScanActive', 'scan'],
            ['the AI queue', 'isAIProcessingActive', 'scan'],
            ['the ignored-face re-check', 'isRecheckActive', 'recheck'],
        ] as const)('waits for %s', (_what, flag, waitingFor) => {
            (AppStateRepository[flag] as any).mockReturnValue(true);

            expect(service.getStatus()).toMatchObject({ state: 'waiting', waitingFor });
        });

        it('says it will try again after the engine failed', async () => {
            mockAiProvider.clusterFaces.mockRejectedValue('clustering failed');

            await step();

            expect(service.getStatus().state).toBe('retrying');
        });

        it('says it will try again when the same batch comes back', async () => {
            mockAiProvider.clusterFaces.mockResolvedValue({ clusters: [], singles: [1, 2, 3] });
            await step();

            await step();

            expect(service.getStatus().state).toBe('retrying');
            expect(mockAiProvider.clusterFaces).toHaveBeenCalledTimes(1);
        });

        it('groups the returned batch again once the wait is over', async () => {
            vi.useFakeTimers();
            mockAiProvider.clusterFaces.mockResolvedValue({ clusters: [], singles: [1, 2, 3] });
            await step();
            await step();

            await vi.advanceTimersByTimeAsync(60_000);
            await step();

            expect(mockAiProvider.clusterFaces).toHaveBeenCalledTimes(2);
            vi.useRealTimers();
        });
    });
});
