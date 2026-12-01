/** "Not a face" answers against a real in-memory library: nothing is ignored, and the user can find and decide every one. */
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
import { CheckSuggestionRepository } from '../../../../electron/data/repositories/CheckSuggestionRepository';
import { FaceRepository } from '../../../../electron/data/repositories/FaceRepository';

const SUSPECT = 10;
const ORPHAN = 11;
type Passes = { processNextBatch(): Promise<void>; processOrphanedFaces(): Promise<void> };

async function runBothChecks(service: BackgroundVerificationService) {
    await (service as unknown as Passes).processNextBatch();
    await (service as unknown as Passes).processOrphanedFaces();
}

const faces = () => testDb.prepare('SELECT id, is_ignored, ignore_source, entity_type FROM faces ORDER BY id').all();

describe('the face check suggests, the user decides', () => {
    beforeEach(() => {
        testDb = new Database(':memory:');
        applyLegacyBaseline(testDb);
        faceFlagsMigration.up(testDb);
        verificationIndexesMigration.up(testDb);
        embeddingNormMigration.up(testDb);
        testDb.prepare(`INSERT INTO photos (id, file_path) VALUES (1, 'a.jpg')`).run();
        const insert = testDb.prepare(
            `INSERT INTO faces (id, photo_id, box_json, score, entity_type, confidence_tier, descriptor, is_ignored, needs_bucketing, verification_attempts)
             VALUES (?, 1, ?, ?, ?, 'unknown', x'00', 0, 0, 0)`,
        );
        const box = JSON.stringify({ x: 50, y: 50, width: 100, height: 120 });
        insert.run(SUSPECT, box, 0.45, 'suspect');
        insert.run(ORPHAN, box, 0.92, 'human');
        vi.mocked(pythonProvider.verifyFace).mockResolvedValue({ is_face: false, confidence: 0.98, reason: 'person' } as never);
    });
    afterEach(() => { testDb.close(); vi.restoreAllMocks(); vi.clearAllMocks(); });

    it('ignores nothing and changes no face when the answer is "not a face"', async () => {
        await runBothChecks(new BackgroundVerificationService(undefined, () => true));

        expect(faces()).toEqual([
            { id: SUSPECT, is_ignored: 0, ignore_source: null, entity_type: 'suspect' },
            { id: ORPHAN, is_ignored: 0, ignore_source: null, entity_type: 'human' },
        ]);
    });

    it('lists both the uncertain face and the confidently detected one for the user', async () => {
        await runBothChecks(new BackgroundVerificationService(undefined, () => true));

        expect(CheckSuggestionRepository.list(0, 50).map(tile => tile.faceId)).toEqual([SUSPECT, ORPHAN]);
        expect(CheckSuggestionRepository.count()).toEqual({ total: 2, turned: 0 });
    });

    it('asks about each of them once', async () => {
        const service = new BackgroundVerificationService(undefined, () => true);

        await runBothChecks(service);
        await runBothChecks(service);

        expect(pythonProvider.verifyFace).toHaveBeenCalledTimes(2);
        expect(FaceRepository.countSuspectFaces()).toBe(0);
    });
});
