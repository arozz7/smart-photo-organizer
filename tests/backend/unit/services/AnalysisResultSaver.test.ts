/** A photo's analysis against a real in-memory library: it is saved completely, or the library stays as it was. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Database from 'better-sqlite3';
import { applyLegacyBaseline } from '../../../../electron/data/migrations/legacyBaseline';
import { embeddingNormMigration } from '../../../../electron/data/migrations/010_embeddingNorm';

let testDb: Database.Database;
vi.mock('electron', () => ({ app: { getPath: vi.fn(() => 'C:\\tmp') } }));
vi.mock('../../../../electron/db', () => ({ getDB: () => testDb }));
vi.mock('../../../../electron/logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock('../../../../electron/store', () => ({
    getAISettings: vi.fn(() => ({ autoAssignThreshold: 0.7, reviewThreshold: 0.9 })),
    ConfigService: {
        getAdvancedFaceSettings: vi.fn(() => ({ scoreThresholdReject: 0.4, scoreThresholdAccept: 0.7, dedupIoUThresh: 0.55 })),
    },
}));

import { saveAnalysisResult, AnalysisNotSaved } from '../../../../electron/core/services/AnalysisResultSaver';
import { FaceService } from '../../../../electron/core/services/FaceService';
import { PendingRescanRepository } from '../../../../electron/data/repositories/PendingRescanRepository';
import { RequestNotAnswered } from '../../../../electron/core/interfaces/RequestNotAnswered';
import logger from '../../../../electron/logger';

const PHOTO = 1;
const box = (x: number) => ({ x, y: 100, width: 200, height: 220 });
const detection = (x: number, descriptor: number[]) => ({ box: box(x), score: 0.9, descriptor, blurScore: 90 });
const answer = (faces: unknown[], extra: Record<string, unknown> = {}) => ({
    type: 'analysis_result', photoId: PHOTO, filePath: 'C:/photos/a.jpg', width: 4000, height: 3000, faces,
    globalBlurScore: 42, description: 'A garden', tags: ['garden'], phash: 'abc', metrics: { scan: 10 }, ...extra,
});

const engine = { searchFaces: vi.fn() };
const save = (message: Record<string, unknown>, cleanRescan = false) => saveAnalysisResult(message, { cleanRescan }, engine);

const faces = () => testDb.prepare('SELECT * FROM faces ORDER BY id').all() as Record<string, unknown>[];
const photo = () => testDb.prepare('SELECT blur_score, description, phash, width FROM photos WHERE id = ?').get(PHOTO) as Record<string, unknown>;
const tags = () => (testDb.prepare('SELECT COUNT(*) AS n FROM photo_tags').get() as { n: number }).n;
const history = () => testDb.prepare('SELECT status, error FROM scan_history').all();
const untouched = { blur_score: null, description: null, phash: null, width: 1 };

function seedFace(id: number, x: number, descriptor: number[], values: { person?: number; confirmed?: number; ignored?: number } = {}) {
    testDb.prepare(`INSERT INTO faces (id, photo_id, box_json, descriptor, person_id, is_confirmed, is_ignored, assignment_source, confidence_tier)
                    VALUES (?, ?, ?, ?, ?, ?, ?, 'manual', 'unknown')`)
        .run(id, PHOTO, JSON.stringify(box(x)), Buffer.from(new Float32Array(descriptor).buffer), values.person ?? null, values.confirmed ?? 0, values.ignored ?? 0);
}

describe('saving a photo analysis', () => {
    beforeEach(() => {
        testDb = new Database(':memory:');
        applyLegacyBaseline(testDb);
        embeddingNormMigration.up(testDb);
        testDb.prepare(`INSERT INTO photos (id, file_path, width, height) VALUES (?, 'C:/photos/a.jpg', 1, 1)`).run(PHOTO);
        testDb.prepare(`INSERT INTO people (id, name) VALUES (7, 'Person 7'), (8, 'Person 8')`).run();
        vi.spyOn(FaceService, 'matchBatch').mockImplementation(async descriptors => descriptors.map(() => null));
    });
    afterEach(() => { testDb.close(); vi.restoreAllMocks(); vi.clearAllMocks(); });

    it('saves the faces, the photo values and the successful scan together, and no description or tags', async () => {
        await save(answer([detection(100, [1, 0])]));

        expect(faces()).toHaveLength(1);
        expect(photo()).toEqual({ blur_score: 42, description: null, phash: 'abc', width: 4000 });
        expect(tags()).toBe(0);
        expect(history()).toEqual([{ status: 'success', error: null }]);
    });

    it('records the scan of a photo without faces', async () => {
        await save(answer([]));

        expect(photo()).toMatchObject({ blur_score: 42 });
        expect(history()).toEqual([{ status: 'success', error: null }]);
    });

    it('saves nothing when the engine stops answering while the faces are being matched', async () => {
        vi.spyOn(FaceService, 'matchBatch').mockRejectedValue(new RequestNotAnswered('shutdown'));

        await expect(save(answer([detection(100, [1, 0])]))).rejects.toBeInstanceOf(RequestNotAnswered);

        expect(faces()).toEqual([]);
        expect(photo()).toEqual(untouched);
        expect(history()).toEqual([]);
    });

    it('saves none of it when one write fails, and records why', async () => {
        testDb.exec(`CREATE TRIGGER fail_values BEFORE UPDATE OF blur_score ON photos BEGIN SELECT RAISE(ABORT, 'disk full'); END`);

        await expect(save(answer([detection(100, [1, 0])]))).rejects.toBeInstanceOf(AnalysisNotSaved);

        expect(faces()).toEqual([]);
        expect(photo()).toEqual(untouched);
        expect(history()).toEqual([{ status: 'error', error: expect.stringContaining('disk full') }]);
    });

    it('does not keep the faces when the record of the scan cannot be written', async () => {
        testDb.exec(`CREATE TRIGGER fail_history BEFORE INSERT ON scan_history BEGIN SELECT RAISE(ABORT, 'disk full'); END`);

        await expect(save(answer([detection(100, [1, 0])]))).rejects.toBeInstanceOf(AnalysisNotSaved);

        expect(faces()).toEqual([]);
        expect(photo()).toEqual(untouched);
    });

    it('records an error the engine answered with, and changes nothing else', async () => {
        await save({ type: 'analysis_result', photoId: PHOTO, error: 'Image Load Failed' });

        expect(photo()).toEqual(untouched);
        expect(history()).toEqual([{ status: 'error', error: 'Image Load Failed' }]);
    });

    it('records nothing when the photo could not be opened because its file cannot be reached (a drive not connected)', async () => {
        await saveAnalysisResult({ type: 'analysis_result', photoId: PHOTO, error: 'Image Load Failed' }, { filePath: 'Z:/not-connected/a.jpg' }, engine);

        expect(history()).toEqual([]);
        expect(photo()).toEqual(untouched);
    });

    it('records the failure when the file is there and still cannot be opened', async () => {
        await saveAnalysisResult({ type: 'analysis_result', photoId: PHOTO, error: 'Image Load Failed' }, { filePath: __filename }, engine);

        expect(history()).toEqual([{ status: 'error', error: 'Image Load Failed' }]);
    });

    it('records nothing about the photo when the engine could not work at all', async () => {
        await save({ type: 'analysis_result', photoId: PHOTO, error: 'AI_MODELS_MISSING' });

        expect(history()).toEqual([]);
    });

    describe('clean rescan', () => {
        beforeEach(() => {
            seedFace(1, 100, [1, 0], { person: 7, confirmed: 1 });
            seedFace(2, 600, [0, 1], { person: 8, confirmed: 1 });
            seedFace(3, 1100, [0, -1], { ignored: 1 });
            PendingRescanRepository.add({ photoId: PHOTO, filePath: 'C:/photos/a.jpg' });
        });

        it('replaces the faces and gives each name to the face that looks the same', async () => {
            await save(answer([detection(900, [0, 1]), detection(1500, [1, 0])]), true);

            expect(faces().map(f => [f.person_id, f.is_confirmed, f.assignment_source])).toEqual([[8, 1, 'manual'], [7, 1, 'manual']]);
            expect(faces().map(f => f.id)).not.toContain(1);
            expect(PendingRescanRepository.list()).toEqual([]);
        });

        it('keeps a confirmed name even when the scan had matched the face by itself', async () => {
            vi.spyOn(FaceService, 'matchBatch').mockResolvedValue([{ personId: 7, personName: 'P', similarity: 0.9, distance: 0.1, matchType: 'faiss' }]);

            await save(answer([detection(100, [1, 0])]), true);

            expect(faces()).toEqual([expect.objectContaining({ person_id: 7, is_confirmed: 1, assignment_source: 'manual' })]);
        });

        it('says how many named faces could not be found again', async () => {
            await save(answer([detection(100, [1, 0])]), true);

            expect(logger.warn).toHaveBeenCalledWith(expect.stringMatching(/1 of 2 named faces could not be re-matched.*Photo 1/));
        });

        it('removes the old faces when the scan finds none', async () => {
            await save(answer([]), true);

            expect(faces()).toEqual([]);
        });

        it.each([
            ['the engine reports an error', async () => save({ type: 'analysis_result', photoId: PHOTO, error: 'Image Load Failed' }, true)],
            ['the engine stops answering', async () => {
                vi.spyOn(FaceService, 'matchBatch').mockRejectedValue(new RequestNotAnswered('exited'));
                await expect(save(answer([detection(100, [1, 0])]), true)).rejects.toThrow();
            }],
            ['saving fails', async () => {
                testDb.exec(`CREATE TRIGGER fail_insert BEFORE INSERT ON faces BEGIN SELECT RAISE(ABORT, 'disk full'); END`);
                await expect(save(answer([detection(100, [1, 0])]), true)).rejects.toThrow();
            }],
        ])('keeps every old face, and stays pending, when %s', async (_why, rescan) => {
            const before = faces();

            await rescan();

            expect(faces()).toEqual(before);
            expect(PendingRescanRepository.list()).toHaveLength(1);
        });
    });
});
