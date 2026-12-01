import { describe, it, expect, beforeEach, vi } from 'vitest';

// Stable mock objects
const mockWindow = {
    isDestroyed: vi.fn(() => false),
    webContents: { send: vi.fn() }
};

const mockDestroyedWindow = {
    isDestroyed: vi.fn(() => true),
    webContents: { send: vi.fn() }
};

const mockPrepare = {
    run: vi.fn((..._args: any[]) => ({ lastInsertRowid: 1 }))
};

const mockDBInstance = {
    prepare: vi.fn(() => mockPrepare),
    transaction: vi.fn((work: () => unknown) => work)
};

// Module mocks before imports
vi.mock('electron', () => ({
    BrowserWindow: {
        getAllWindows: vi.fn(() => [mockWindow])
    }
}));

vi.mock('../../../../electron/logger', () => ({
    default: {
        info: vi.fn(),
        error: vi.fn(),
        warn: vi.fn(),
        debug: vi.fn()
    }
}));

vi.mock('../../../../electron/data/repositories/FaceRepository', () => ({
    FaceRepository: {
        getSuspectFaces: vi.fn(() => []),
        countSuspectFaces: vi.fn(() => 0),
        getOrphanedFaces: vi.fn(() => []),
        countOrphanedFaces: vi.fn(() => 0),
        ignoreFaces: vi.fn(),
        updateFaceEntityType: vi.fn(),
        updateFaceDemographics: vi.fn(),
        markFaceAsRejected: vi.fn(),
        incrementVerificationAttempts: vi.fn(() => 1),
        getFacesByPhoto: vi.fn(() => [])
    }
}));

vi.mock('../../../../electron/data/repositories/CheckSuggestionRepository', () => ({
    CheckSuggestionRepository: { record: vi.fn() }
}));

vi.mock('../../../../electron/infrastructure/PythonAIProvider', () => ({
    pythonProvider: {
        verifyFace: vi.fn(),
        detectFacesInRegion: vi.fn()
    }
}));

vi.mock('../../../../electron/data/repositories/AppStateRepository', () => ({
    AppStateRepository: {
        isAIProcessingActive: vi.fn(() => false),
        isScanActive: vi.fn(() => false)
    }
}));

vi.mock('../../../../electron/db', () => ({
    getDB: vi.fn(() => mockDBInstance)
}));

// Imports after mocks
import { BrowserWindow } from 'electron';
import { FaceRepository } from '../../../../electron/data/repositories/FaceRepository';
import { pythonProvider } from '../../../../electron/infrastructure/PythonAIProvider';
import { CheckSuggestionRepository } from '../../../../electron/data/repositories/CheckSuggestionRepository';
import { AppStateRepository } from '../../../../electron/data/repositories/AppStateRepository';
import { BackgroundVerificationService } from '../../../../electron/core/services/BackgroundVerificationService';
import { RequestNotAnswered } from '../../../../electron/core/interfaces/RequestNotAnswered';

// Test helper
function createSuspectFace(overrides: Record<string, any> = {}) {
    return {
        id: 1,
        photo_id: 100,
        box_json: '{"x":100,"y":100,"width":200,"height":250}',
        file_path: '/photos/test.jpg',
        score: 0.55,
        face_quality: 0.5,
        verification_attempts: 0,
        preview_cache_path: null,
        ...overrides
    };
}

describe('BackgroundVerificationService', () => {
    let service: BackgroundVerificationService;

    beforeEach(() => {
        vi.clearAllMocks();
        service = new BackgroundVerificationService(undefined, () => true);

        // Reset default mock returns
        vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([]);
        vi.mocked(FaceRepository.countSuspectFaces).mockReturnValue(0);
        vi.mocked(FaceRepository.getOrphanedFaces).mockReturnValue([]);
        vi.mocked(FaceRepository.countOrphanedFaces).mockReturnValue(0);
        vi.mocked(FaceRepository.incrementVerificationAttempts).mockReturnValue(1);
        vi.mocked(FaceRepository.getFacesByPhoto).mockReturnValue([]);
        vi.mocked(AppStateRepository.isAIProcessingActive).mockReturnValue(false);
        vi.mocked(AppStateRepository.isScanActive).mockReturnValue(false);
        vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([mockWindow as any]);
    });

    describe('the "when may background AI work run" choice', () => {
        it('verifies nothing while the work is held (suspect and orphaned faces)', async () => {
            const held = new BackgroundVerificationService({ isHeld: () => true });
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([createSuspectFace() as any]);
            vi.mocked(FaceRepository.getOrphanedFaces).mockReturnValue([createSuspectFace({ id: 2 }) as any]);

            await (held as any).processNextBatch();
            await (held as any).processOrphanedFaces();

            expect(pythonProvider.verifyFace).not.toHaveBeenCalled();
        });
    });

    describe('Phase 90 Core Logic — VLM as Negative Filter', () => {
        it('VLM says false → saved as a suggestion; the face is neither ignored nor accepted', async () => {
            // Arrange
            const face = createSuspectFace();
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([face as any]);
            vi.mocked(FaceRepository.countSuspectFaces).mockReturnValue(1);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue({
                is_face: false,
                confidence: 0.8,
                reason: 'rock'
            });

            // Act
            await (service as any).processNextBatch();

            // Assert
            expect(CheckSuggestionRepository.record).toHaveBeenCalledWith(face.id, expect.any(String));
            expect(FaceRepository.ignoreFaces).not.toHaveBeenCalled();
            expect(FaceRepository.updateFaceEntityType).not.toHaveBeenCalled();
        });

        it('VLM says true (normal aspect) → face accepted as human', async () => {
            // Arrange
            const face = createSuspectFace(); // 200x250 = aspect 0.8
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([face as any]);
            vi.mocked(FaceRepository.countSuspectFaces).mockReturnValue(1);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue({
                is_face: true,
                confidence: 0.9
            });

            // Act
            await (service as any).processNextBatch();

            // Assert
            expect(FaceRepository.updateFaceEntityType).toHaveBeenCalledWith(face.id, 'human');
            expect(FaceRepository.ignoreFaces).not.toHaveBeenCalled();
        });

        it('VLM says true with demographics → demographics applied', async () => {
            // Arrange
            const face = createSuspectFace();
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([face as any]);
            vi.mocked(FaceRepository.countSuspectFaces).mockReturnValue(1);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue({
                is_face: true,
                confidence: 0.9,
                suggested_metadata: { gender: 'F', age: 30 }
            });

            // Act
            await (service as any).processNextBatch();

            // Assert
            expect(FaceRepository.updateFaceEntityType).toHaveBeenCalledWith(face.id, 'human');
            expect(FaceRepository.updateFaceDemographics).toHaveBeenCalledWith(
                face.id,
                { gender: 'F', age: 30 }
            );
        });

        it('VLM answers that it does not know → face accepted as human', async () => {
            // Arrange
            const face = createSuspectFace();
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([face as any]);
            vi.mocked(FaceRepository.countSuspectFaces).mockReturnValue(1);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue({
                is_face: null,
                confidence: 0.2
            });

            // Act
            await (service as any).processNextBatch();

            // Assert
            expect(FaceRepository.updateFaceEntityType).toHaveBeenCalledWith(face.id, 'human');
            expect(FaceRepository.ignoreFaces).not.toHaveBeenCalled();
            expect(FaceRepository.incrementVerificationAttempts).not.toHaveBeenCalled();
        });

        it('no suspect faces → batch is a no-op', async () => {
            // Arrange
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([]);

            // Act
            await (service as any).processNextBatch();

            // Assert
            expect(pythonProvider.verifyFace).not.toHaveBeenCalled();
        });
    });

    describe('Multi-Face Split Logic', () => {
        it('wide aspect ratio + multi-face detected → split', async () => {
            // Arrange: wide box (400x200, aspect 2.0)
            const face = createSuspectFace({
                box_json: '{"x":50,"y":50,"width":400,"height":200}'
            });
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([face as any]);
            vi.mocked(FaceRepository.countSuspectFaces).mockReturnValue(1);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue({
                is_face: true,
                confidence: 0.85,
                suggested_metadata: { is_multi_face: true }
            });
            vi.mocked(pythonProvider.detectFacesInRegion).mockResolvedValue({
                faceCount: 2,
                faces: [
                    { box: { x: 60, y: 60, width: 150, height: 180 }, score: 0.8, embedding: null },
                    { box: { x: 280, y: 60, width: 150, height: 180 }, score: 0.75, embedding: null }
                ]
            });

            // Act
            await (service as any).processNextBatch();

            // Assert
            expect(FaceRepository.markFaceAsRejected).toHaveBeenCalledWith(face.id);
            expect(mockPrepare.run).toHaveBeenCalledTimes(2); // 2 new faces inserted
            expect(FaceRepository.updateFaceEntityType).not.toHaveBeenCalled();
        });

        it('multi-face hint but detector finds only 1 → keep as human', async () => {
            // Arrange
            const face = createSuspectFace({
                box_json: '{"x":50,"y":50,"width":400,"height":200}'
            });
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([face as any]);
            vi.mocked(FaceRepository.countSuspectFaces).mockReturnValue(1);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue({
                is_face: true,
                confidence: 0.85,
                suggested_metadata: { is_multi_face: true }
            });
            // First call (default scale) returns 1, second call (640) also returns 1
            vi.mocked(pythonProvider.detectFacesInRegion)
                .mockResolvedValueOnce({
                    faceCount: 1,
                    faces: [{ box: { x: 60, y: 60, width: 150, height: 180 }, score: 0.8, embedding: null }]
                })
                .mockResolvedValueOnce({
                    faceCount: 1,
                    faces: [{ box: { x: 60, y: 60, width: 150, height: 180 }, score: 0.8, embedding: null }]
                });

            // Act
            await (service as any).processNextBatch();

            // Assert
            expect(FaceRepository.updateFaceEntityType).toHaveBeenCalledWith(face.id, 'human');
            expect(FaceRepository.markFaceAsRejected).not.toHaveBeenCalled();
        });

        it('multi-face retry at 640px scale finds more faces → split proceeds', async () => {
            // Arrange
            const face = createSuspectFace({
                box_json: '{"x":50,"y":50,"width":400,"height":200}'
            });
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([face as any]);
            vi.mocked(FaceRepository.countSuspectFaces).mockReturnValue(1);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue({
                is_face: true,
                confidence: 0.85,
                suggested_metadata: { is_multi_face: true }
            });
            // First call returns 1 face, second (640 scale) returns 2
            vi.mocked(pythonProvider.detectFacesInRegion)
                .mockResolvedValueOnce({
                    faceCount: 1,
                    faces: [{ box: { x: 60, y: 60, width: 150, height: 180 }, score: 0.8, embedding: null }]
                })
                .mockResolvedValueOnce({
                    faceCount: 2,
                    faces: [
                        { box: { x: 60, y: 60, width: 150, height: 180 }, score: 0.8, embedding: null },
                        { box: { x: 280, y: 60, width: 150, height: 180 }, score: 0.75, embedding: null }
                    ]
                });

            // Act
            await (service as any).processNextBatch();

            // Assert
            expect(pythonProvider.detectFacesInRegion).toHaveBeenCalledTimes(2);
            expect(pythonProvider.detectFacesInRegion).toHaveBeenLastCalledWith(
                face.file_path,
                expect.any(Object),
                expect.objectContaining({ detSize: [640, 640] }),
                { lane: 'background' }
            );
            expect(FaceRepository.markFaceAsRejected).toHaveBeenCalledWith(face.id);
            expect(mockPrepare.run).toHaveBeenCalledTimes(2);
        });
    });

    describe('Service Lifecycle', () => {
        it('pauses when scanning is active', async () => {
            // Arrange
            vi.mocked(AppStateRepository.isAIProcessingActive).mockReturnValue(true);

            // Act — call runLoop but stop after first iteration
            // We test via processNextBatch indirection through the loop
            // Instead, verify the guard in runLoop by checking getSuspectFaces is not called
            // We need to test the loop behavior, so we'll spy on sleep to break out
            const sleepSpy = vi.spyOn(service as any, 'sleep').mockResolvedValue(undefined);
            (service as any).shouldStop = false;

            // Run one iteration then stop
            let iterationCount = 0;
            sleepSpy.mockImplementation(async () => {
                iterationCount++;
                if (iterationCount >= 1) {
                    (service as any).shouldStop = true;
                }
            });

            await (service as any).runLoop();

            // Assert
            expect(FaceRepository.getSuspectFaces).not.toHaveBeenCalled();
        });

        /** Runs the loop until its first sleep, so only the first pass over the guard is seen. */
        async function runLoopOnePass() {
            const sleepSpy = vi.spyOn(service as any, 'sleep').mockImplementation(async () => {
                (service as any).shouldStop = true;
            });
            (service as any).shouldStop = false;
            await (service as any).runLoop();
            return sleepSpy;
        }

        it('pauses while a folder import (file scan) is running, not only while faces are analysed', async () => {
            vi.mocked(AppStateRepository.isScanActive).mockReturnValue(true);

            await runLoopOnePass();

            expect(FaceRepository.getSuspectFaces).not.toHaveBeenCalled();
            expect(FaceRepository.getOrphanedFaces).not.toHaveBeenCalled();
        });

        it('waits for a stretch of quiet before the first batch (the busy flag drops between two photos of a scan)', async () => {
            await runLoopOnePass(); // nothing is running, but it was not quiet before

            expect(FaceRepository.getSuspectFaces).not.toHaveBeenCalled();
        });

        it('leaves the rest of a batch when a scan starts in the middle of it', async () => {
            const faces = [1, 2, 3].map(id => createSuspectFace({ id }));
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue(faces as any);
            vi.mocked(pythonProvider.verifyFace).mockImplementation(async () => {
                vi.mocked(AppStateRepository.isAIProcessingActive).mockReturnValue(true); // the user unpauses the scan
                return { is_face: true, confidence: 0.9 };
            });

            await (service as any).processNextBatch();

            expect(pythonProvider.verifyFace).toHaveBeenCalledTimes(1);
        });

        it('leaves the rest of an orphan batch when a scan starts in the middle of it', async () => {
            const faces = [1, 2, 3].map(id => createSuspectFace({ id }));
            vi.mocked(FaceRepository.getOrphanedFaces).mockReturnValue(faces as any);
            vi.mocked(pythonProvider.verifyFace).mockImplementation(async () => {
                vi.mocked(AppStateRepository.isScanActive).mockReturnValue(true);
                return { is_face: true, confidence: 0.9 };
            });

            await (service as any).processOrphanedFaces();

            expect(pythonProvider.verifyFace).toHaveBeenCalledTimes(1);
        });

        it('asks the engine for suspect faces in the background lane, so a page the user opens is not kept waiting behind it', async () => {
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([createSuspectFace({ id: 1 })] as any);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue({ is_face: true, confidence: 0.9 });

            await (service as any).processNextBatch();

            expect(pythonProvider.verifyFace).toHaveBeenCalledWith(expect.any(String), expect.any(Object), { lane: 'background' });
        });

        it('asks the engine for orphaned faces in the background lane too', async () => {
            vi.mocked(FaceRepository.getOrphanedFaces).mockReturnValue([createSuspectFace({ id: 1 })] as any);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue({ is_face: true, confidence: 0.9 });

            await (service as any).processOrphanedFaces();

            expect(pythonProvider.verifyFace).toHaveBeenCalledWith(expect.any(String), expect.any(Object), { lane: 'background' });
        });

        it('reads the pending count only for the idle log line (at most every 30 s), never while there is work', async () => {
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([]);
            await (service as any).processNextBatch();
            await (service as any).processNextBatch();
            expect(FaceRepository.countSuspectFaces).toHaveBeenCalledTimes(1);

            vi.mocked(FaceRepository.countSuspectFaces).mockClear();
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([createSuspectFace() as any]);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue({ is_face: true, confidence: 0.9 });
            await (service as any).processNextBatch();
            expect(FaceRepository.countSuspectFaces).not.toHaveBeenCalled();
            expect(FaceRepository.countOrphanedFaces).not.toHaveBeenCalled();
        });

        it('exception during processing → attempts incremented', async () => {
            // Arrange
            const face = createSuspectFace();
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([face as any]);
            vi.mocked(FaceRepository.countSuspectFaces).mockReturnValue(1);
            vi.mocked(pythonProvider.verifyFace).mockRejectedValue(new Error('VLM crash'));
            vi.mocked(FaceRepository.incrementVerificationAttempts).mockReturnValue(1);

            // Act
            await (service as any).processNextBatch();

            // Assert
            expect(FaceRepository.incrementVerificationAttempts).toHaveBeenCalledWith(face.id);
        });

        it('the third failed check sets the face aside without accepting or ignoring it', async () => {
            const face = createSuspectFace();
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([face as any]);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue({ is_face: null, confidence: 0, error: 'exception:Image load failed' });
            vi.mocked(FaceRepository.incrementVerificationAttempts).mockReturnValue(3);

            await (service as any).processNextBatch();

            expect(FaceRepository.incrementVerificationAttempts).toHaveBeenCalledWith(face.id);
            expect(FaceRepository.markFaceAsRejected).not.toHaveBeenCalled();
            expect(FaceRepository.updateFaceEntityType).not.toHaveBeenCalled();
            expect(FaceRepository.ignoreFaces).not.toHaveBeenCalled();
        });
    });

    describe('a check that got no real answer leaves the face to be checked again', () => {
        const nothingWritten = () => {
            expect(FaceRepository.updateFaceEntityType).not.toHaveBeenCalled();
            expect(FaceRepository.updateFaceDemographics).not.toHaveBeenCalled();
            expect(FaceRepository.ignoreFaces).not.toHaveBeenCalled();
            expect(FaceRepository.markFaceAsRejected).not.toHaveBeenCalled();
            expect(FaceRepository.incrementVerificationAttempts).not.toHaveBeenCalled();
            expect(CheckSuggestionRepository.record).not.toHaveBeenCalled();
            expect(mockPrepare.run).not.toHaveBeenCalled();
        };
        const wide = () => createSuspectFace({ box_json: '{"x":50,"y":50,"width":400,"height":200}' });
        const multiFace = { is_face: true, confidence: 0.85, suggested_metadata: { is_multi_face: true } } as any;

        it.each(['shutdown', 'exited', 'timeout'] as const)('suspect face, engine gave no answer (%s)', async reason => {
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([createSuspectFace({ id: 1 }), createSuspectFace({ id: 2 })] as any);
            vi.mocked(pythonProvider.verifyFace).mockRejectedValue(new RequestNotAnswered(reason));

            await (service as any).processNextBatch();

            nothingWritten();
            expect(pythonProvider.verifyFace).toHaveBeenCalledTimes(1);
        });

        it.each(['VLM not initialized', 'CUDA out of memory'])('the vision model cannot work (%s): not counted against the face', async error => {
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([createSuspectFace({ id: 1 }), createSuspectFace({ id: 2 })] as any);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue({ is_face: null, confidence: 0, error: `exception:${error}` });

            await (service as any).processNextBatch();

            nothingWritten();
            expect(pythonProvider.verifyFace).toHaveBeenCalledTimes(1);
        });

        it('stops asking for a while once the vision model could not work', async () => {
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([createSuspectFace()] as any);
            vi.mocked(FaceRepository.getOrphanedFaces).mockReturnValue([createSuspectFace({ id: 2 })] as any);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue({ is_face: null, confidence: 0, error: 'exception:VLM not initialized' });

            await (service as any).processNextBatch();
            await (service as any).processOrphanedFaces();
            await (service as any).processNextBatch();

            expect(pythonProvider.verifyFace).toHaveBeenCalledTimes(1);
        });

        it('holds nothing against a face whose photo cannot be reached', async () => {
            const away = new BackgroundVerificationService(undefined, () => false);
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([createSuspectFace()] as any);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue({ is_face: null, confidence: 0, error: 'exception:Image load failed' });

            await (away as any).processNextBatch();
            await (away as any).processNextBatch();

            nothingWritten();
            expect(pythonProvider.verifyFace).toHaveBeenCalledTimes(1);
        });

        it('skips for the rest of the session a face that timed out three times, so the others get their turn', async () => {
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([createSuspectFace({ id: 1 }), createSuspectFace({ id: 2 })] as any);
            vi.mocked(pythonProvider.verifyFace).mockRejectedValue(new RequestNotAnswered('timeout'));
            for (let i = 0; i < 3; i++) await (service as any).processNextBatch();
            vi.mocked(pythonProvider.verifyFace).mockClear();
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue({ is_face: true, confidence: 0.9 });

            await (service as any).processNextBatch();

            expect(FaceRepository.updateFaceEntityType).toHaveBeenCalledTimes(1);
            expect(FaceRepository.updateFaceEntityType).toHaveBeenCalledWith(2, 'human');
        });

        it('two-face box: the app quits while the faces are being separated', async () => {
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([wide()] as any);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue(multiFace);
            vi.mocked(pythonProvider.detectFacesInRegion).mockRejectedValue(new RequestNotAnswered('shutdown'));

            await (service as any).processNextBatch();

            nothingWritten();
        });

        it('two-face box: the detector fails, which counts as a failed check and rejects nothing', async () => {
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([wide()] as any);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue(multiFace);
            vi.mocked(pythonProvider.detectFacesInRegion).mockResolvedValue({ faceCount: 0, faces: [], error: 'Image load failed' });

            await (service as any).processNextBatch();

            expect(FaceRepository.markFaceAsRejected).not.toHaveBeenCalled();
            expect(FaceRepository.updateFaceEntityType).not.toHaveBeenCalled();
            expect(FaceRepository.incrementVerificationAttempts).toHaveBeenCalledWith(1);
        });

        it.each(['shutdown', 'timeout'] as const)('orphaned face, engine gave no answer (%s): not marked as checked', async reason => {
            vi.mocked(FaceRepository.getOrphanedFaces).mockReturnValue([createSuspectFace({ id: 5 })] as any);
            vi.mocked(pythonProvider.verifyFace).mockRejectedValue(new RequestNotAnswered(reason));

            await (service as any).processOrphanedFaces();

            nothingWritten();
        });

        it('orphaned face, the check fails: not marked as checked, and left alone after three tries', async () => {
            vi.mocked(FaceRepository.getOrphanedFaces).mockReturnValue([createSuspectFace({ id: 5 })] as any);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue({ is_face: null, confidence: 0, error: 'exception:Image load failed' });

            for (let i = 0; i < 5; i++) await (service as any).processOrphanedFaces();

            nothingWritten();
            expect(pythonProvider.verifyFace).toHaveBeenCalledTimes(3);
        });
    });

    describe('Orphaned Face Verification', () => {
        it('orphan answered "no" → saved as a suggestion and marked as asked; not ignored', async () => {
            // Arrange
            const face = createSuspectFace({ id: 42, photo_id: 200 });
            vi.mocked(FaceRepository.getOrphanedFaces).mockReturnValue([face as any]);
            vi.mocked(FaceRepository.countOrphanedFaces).mockReturnValue(1);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue({
                is_face: false,
                confidence: 0.9,
                reason: 'cartoon'
            });

            // Act
            await (service as any).processOrphanedFaces();

            // Assert
            expect(CheckSuggestionRepository.record).toHaveBeenCalledWith(face.id, expect.any(String));
            expect(FaceRepository.incrementVerificationAttempts).toHaveBeenCalledWith(face.id);
            expect(FaceRepository.ignoreFaces).not.toHaveBeenCalled();
        });

        it('orphan confirmed by VLM → face unchanged (ignoreFaces not called)', async () => {
            // Arrange
            const face = createSuspectFace({ id: 43, photo_id: 201 });
            vi.mocked(FaceRepository.getOrphanedFaces).mockReturnValue([face as any]);
            vi.mocked(FaceRepository.countOrphanedFaces).mockReturnValue(1);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue({
                is_face: true,
                confidence: 0.85
            });

            // Act
            await (service as any).processOrphanedFaces();

            // Assert
            expect(FaceRepository.ignoreFaces).not.toHaveBeenCalled();
        });

        it('no orphaned faces → verifyFace not called', async () => {
            // Arrange
            vi.mocked(FaceRepository.getOrphanedFaces).mockReturnValue([]);

            // Act
            await (service as any).processOrphanedFaces();

            // Assert
            expect(pythonProvider.verifyFace).not.toHaveBeenCalled();
        });
    });

    describe('IPC Notifications', () => {
        it('photo change notification sent to non-destroyed windows only', async () => {
            // Arrange
            vi.mocked(BrowserWindow.getAllWindows).mockReturnValue([
                mockWindow as any,
                mockDestroyedWindow as any
            ]);
            const face = createSuspectFace();
            vi.mocked(FaceRepository.getSuspectFaces).mockReturnValue([face as any]);
            vi.mocked(FaceRepository.countSuspectFaces).mockReturnValue(1);
            vi.mocked(pythonProvider.verifyFace).mockResolvedValue({
                is_face: true,
                confidence: 0.8
            });

            // Act
            await (service as any).processNextBatch();

            // Assert
            expect(mockWindow.webContents.send).toHaveBeenCalledWith(
                'background-verification-result',
                { photoId: face.photo_id }
            );
            expect(mockDestroyedWindow.webContents.send).not.toHaveBeenCalled();
        });
    });
});
