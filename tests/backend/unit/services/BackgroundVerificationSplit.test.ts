/** Separating a two-face box against a real in-memory library: it happens completely or not at all. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';
import { faceFlagsMigration } from '../../../../electron/data/migrations/003_faceFlags';
import { verificationIndexesMigration } from '../../../../electron/data/migrations/006_verificationIndexes';
import { embeddingNormMigration } from '../../../../electron/data/migrations/010_embeddingNorm';

let testDb: Database.Database;
vi.mock('electron', () => ({ app: { getPath: vi.fn(() => 'C:\\tmp') }, BrowserWindow: { getAllWindows: () => [] } }));
vi.mock('../../../../electron/db', () => ({ getDB: () => testDb }));
vi.mock('../../../../electron/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock('../../../../electron/infrastructure/PythonAIProvider', () => ({
    pythonProvider: { verifyFace: vi.fn(), detectFacesInRegion: vi.fn() },
}));

import { BackgroundVerificationService } from '../../../../electron/core/services/BackgroundVerificationService';
import { pythonProvider } from '../../../../electron/infrastructure/PythonAIProvider';
import { FaceRepository } from '../../../../electron/data/repositories/FaceRepository';

const found = (x: number, embedding: number[] | null = null) => ({ box: { x, y: 60, width: 150, height: 180 }, score: 0.8, embedding });
const faces = () => testDb.prepare('SELECT id, is_ignored, entity_type, verification_attempts, assignment_source FROM faces ORDER BY id').all() as Record<string, unknown>[];
const check = (service: BackgroundVerificationService) => (service as unknown as { processNextBatch(): Promise<void> }).processNextBatch();

describe('face check against a real library', () => {
    beforeEach(() => {
        testDb = new Database(':memory:');
        applyLegacyBaseline(testDb);
        faceFlagsMigration.up(testDb);
        verificationIndexesMigration.up(testDb);
        embeddingNormMigration.up(testDb);
        testDb.prepare(`INSERT INTO photos (id, file_path) VALUES (1, 'a.jpg')`).run();
        testDb.prepare(`INSERT INTO faces (id, photo_id, box_json, entity_type, is_ignored) VALUES (10, 1, ?, 'suspect', 0)`)
            .run(JSON.stringify({ x: 50, y: 50, width: 400, height: 200 }));
        vi.mocked(pythonProvider.verifyFace).mockResolvedValue({ is_face: true, confidence: 0.9, suggested_metadata: { is_multi_face: true } } as never);
        vi.mocked(pythonProvider.detectFacesInRegion).mockResolvedValue({ faceCount: 2, faces: [found(60), found(280)] });
    });
    afterEach(() => { testDb.close(); vi.restoreAllMocks(); });

    it('replaces the box with the faces found in it', async () => {
        await check(new BackgroundVerificationService(undefined, () => true));

        expect(faces().map(f => [f.is_ignored, f.assignment_source])).toEqual([[1, 'manual'], [0, 'split_multiface'], [0, 'split_multiface']]);
    });

    it('keeps the box as it was when saving one of the new faces fails', async () => {
        testDb.exec(`CREATE TRIGGER fail_second BEFORE INSERT ON faces WHEN NEW.box_json LIKE '%280%'
                     BEGIN SELECT RAISE(ABORT, 'disk full'); END`);

        await check(new BackgroundVerificationService(undefined, () => true));

        expect(faces()).toEqual([expect.objectContaining({ id: 10, is_ignored: 0, entity_type: 'suspect', verification_attempts: 1 })]);
    });

    it('no longer asks about a face after three failed checks, and leaves it unconfirmed', async () => {
        vi.mocked(pythonProvider.verifyFace).mockResolvedValue({ is_face: null, confidence: 0, error: 'exception:Image load failed' });
        const service = new BackgroundVerificationService(undefined, () => true);

        for (let i = 0; i < 5; i++) await check(service);

        expect(pythonProvider.verifyFace).toHaveBeenCalledTimes(3);
        expect(FaceRepository.countSuspectFaces()).toBe(0);
        expect(faces()).toEqual([expect.objectContaining({ id: 10, is_ignored: 0, entity_type: 'suspect', verification_attempts: 3 })]);
    });
});
