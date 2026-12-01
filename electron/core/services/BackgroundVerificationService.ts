import { BrowserWindow } from 'electron';
import { BACKGROUND } from '../interfaces/IAIProvider';
import logger from '../../logger';
import { IService } from '../interfaces/IService';
import { FaceRepository } from '../../data/repositories/FaceRepository';
import { CheckSuggestionRepository } from '../../data/repositories/CheckSuggestionRepository';
import { pythonProvider } from '../../infrastructure/PythonAIProvider';
import { AppStateRepository } from '../../data/repositories/AppStateRepository';
import { QuietGate } from './QuietGate';
import { embeddingNorm } from '../../data/repositories/searchIndexFaces';
import type { BackgroundAiHold } from './BackgroundAiPolicy';
import { Sleeper } from './Sleeper';
import { FailureCounter } from './FailureCounter';
import { isEngineUnable } from './engineUnable';
import { RequestNotAnswered } from '../interfaces/RequestNotAnswered';
import { MAX_VERIFICATION_ATTEMPTS } from '../../data/repositories/verificationQueries';
import { getDB } from '../../db';
import { existsSync } from 'node:fs';

/** Background face checks start only after this long without a scan (see the quiet gate in the class). */
const QUIET_BEFORE_START_MS = 10_000;
const BATCH_SIZE = 10;
/** How long to wait before asking again after the vision model could not work at all. */
const ENGINE_UNABLE_PAUSE_MS = 5 * 60_000;

interface CheckableFace {
    id: number;
    photo_id: number;
    box_json: string;
    file_path: string;
}

type Box = { x: number; y: number; width: number; height: number };
type DetectedFace = { box: Box; score: number; embedding: number[] | null };

const toCorners = (box: Box) => ({ x1: box.x, y1: box.y, x2: box.x + box.width, y2: box.y + box.height });

/**
 * Background service that asks the vision model about low-confidence face detections ('suspect' faces) and about faces that
 * matched nothing (Phase 56: Background VLM Verification).
 *
 * A "not a face" answer never ignores a face: the model is wrong about too many real ones. It is saved as a suggestion that
 * the user decides about (Not a Face? > Background check), and the face is not asked about again.
 *
 * A face is changed only on an answer about it. When the engine gives none (closing, stopped, too slow) or cannot work,
 * the face stays as it was and is checked again. A check that fails is counted; after three the face is left unconfirmed.
 */
export class BackgroundVerificationService implements IService {
    private isRunning = false;
    private shouldStop = false;
    private lastLogTime = 0;
    private loopDone: Promise<void> = Promise.resolve();
    private readonly sleeper = new Sleeper();
    private readonly timeouts = new FailureCounter();
    private readonly orphanFailures = new FailureCounter();
    private engineUnableUntil = 0;
    // Each check holds the engine for about a second and the engine answers one request at a time, so a batch that starts
    // between two photos of a scan makes the scan's own requests wait (saving the faces of one photo took 3.6 s, up to 11.5 s).
    private readonly quietGate = new QuietGate(QUIET_BEFORE_START_MS);

    constructor(
        private readonly hold: BackgroundAiHold = { isHeld: () => false },
        private readonly fileExists: (filePath: string) => boolean = existsSync,
    ) {}

    /** A scan, a folder import or the face analysis queue is running, or the user's choice keeps this work waiting. */
    private workIsRunning(): boolean {
        return AppStateRepository.isAIProcessingActive() || AppStateRepository.isScanActive() || this.hold.isHeld();
    }

    /** Whether the batch in progress should end here. */
    private mustPause(): boolean {
        return this.shouldStop || this.workIsRunning() || Date.now() < this.engineUnableUntil;
    }

    async start(): Promise<void> {
        if (this.isRunning) {
            logger.warn('[BackgroundVerificationService] Already running');
            return;
        }

        this.isRunning = true;
        this.shouldStop = false;
        this.sleeper.reset();
        logger.info('[BackgroundVerificationService] Starting...');

        this.loopDone = this.runLoop();
    }

    /** Resolves when the check in progress has been saved (or given up) and the loop has exited. */
    async stop(): Promise<void> {
        if (!this.isRunning) return;

        logger.info('[BackgroundVerificationService] Stop requested.');
        this.shouldStop = true;
        this.sleeper.cancel();
        await this.loopDone;
        this.isRunning = false;
    }

    isServiceRunning(): boolean {
        return this.isRunning;
    }

    private async runLoop(): Promise<void> {
        while (!this.shouldStop) {
            try {
                // Wait while anything is scanning, and for a stretch of quiet after it (the busy flag drops between photos)
                if (!this.quietGate.isQuiet(this.workIsRunning())) {
                    await this.sleep(5000);
                    continue;
                }

                // Process suspect faces (primary pipeline)
                await this.processNextBatch();

                // Process orphaned faces (secondary pass — catch false positives that slipped bucketing)
                await this.processOrphanedFaces();

                // Sleep between batches
                await this.sleep(5000);
            } catch (e) {
                logger.error('[BackgroundVerificationService] Loop error:', e);
                await this.sleep(10000); // Longer sleep on error
            }
        }

        logger.info('[BackgroundVerificationService] Stopped.');
    }

    private async processNextBatch(): Promise<void> {
        // Fetch suspect faces (ordered by recent photos first), asking for more when some are set aside for this session
        const suspects = FaceRepository.getSuspectFaces(BATCH_SIZE + this.timeouts.setAsideCount)
            .filter(face => !this.timeouts.isSetAside(face.id));

        if (suspects.length === 0) {
            // Log periodically to show service is alive (every ~30 seconds); the count is only read when it is logged
            if (!this.lastLogTime || Date.now() - this.lastLogTime > 30000) {
                logger.info(`[BackgroundVerificationService] No suspect faces to verify (total pending: ${FaceRepository.countSuspectFaces()})`);
                this.lastLogTime = Date.now();
            }
            return;
        }

        logger.info(`[BackgroundVerificationService] Processing ${suspects.length} suspect faces`);

        for (const face of suspects) {
            if (this.mustPause()) break; // e.g. a scan started: leave the rest for the next quiet time

            try {
                await this.checkSuspect(face);
                await this.sleep(100); // Yield to event loop between faces
            } catch (e) {
                if (e instanceof RequestNotAnswered) {
                    this.noteNoAnswer(face.id, e);
                    break;
                }
                this.noteFailedCheck(face, e);
            }
        }
    }

    /** Asks about one suspect face and saves the answer. Throws, having saved nothing, when there is no answer to save. */
    private async checkSuspect(face: CheckableFace): Promise<void> {
        const box: Box = JSON.parse(face.box_json);
        // [Phase 58 Part 3] A very wide box may hold several faces
        const aspectRatio = box.width / box.height;

        const result = await pythonProvider.verifyFace(face.file_path, toCorners(box), BACKGROUND);
        if (result.error) {
            this.failOrPause(result.error);
            return;
        }

        // [Phase 90] The VLM is only asked for doubts: it cannot override the detector, and its "no" is only a suggestion.
        if (result.is_face === false) {
            CheckSuggestionRepository.record(face.id, new Date().toISOString());
            logger.info(`[BackgroundVerificationService] Face ${face.id} suggested as not a face (reason: ${result.reason})`);
            return;
        }

        const isMultiFace = (result.suggested_metadata as { is_multi_face?: boolean } | undefined)?.is_multi_face === true;
        if (result.is_face === true && (aspectRatio > 1.5 || isMultiFace)) {
            logger.info(`[BackgroundVerificationService] Face ${face.id} flagged for split check. Aspect: ${aspectRatio.toFixed(2)}, Multi-Face Trigger: ${isMultiFace}`);
            const region = await this.findFacesInBox(face, box, isMultiFace);
            if (region.error) {
                this.failOrPause(region.error);
                return;
            }
            if (region.faceCount > 1) {
                this.splitFace(face, region.faces);
                this.notifyPhotoChanged(face.photo_id);
                logger.info(`[BackgroundVerificationService] Successfully split face ${face.id} into ${region.faceCount} individual faces`);
                return;
            }
            if (isMultiFace) {
                // The VLM sees several people but the detector finds one: a merged face is better than no face.
                logger.info(`[BackgroundVerificationService] Split Failed for Face ${face.id}: VLM detected multiple people but detector found only ${region.faceCount}. Keeping original face.`);
            }
        }

        // Confirmed, or the VLM answered that it does not know: the detector's 0.40+ score is trusted.
        this.acceptAsHuman(face, result.suggested_metadata);
        logger.info(`[BackgroundVerificationService] Face ${face.id} ${result.is_face === true ? `verified as human (confidence: ${result.confidence})` : 'accepted as human (VLM unsure, trusting detector score)'}`);
    }

    /** An error answer: pause if the engine cannot work, otherwise the check of this face failed. */
    private failOrPause(error: string): void {
        if (!isEngineUnable(error)) throw new Error(error);
        this.pauseForEngine(error);
    }

    private pauseForEngine(error: string): void {
        this.engineUnableUntil = Date.now() + ENGINE_UNABLE_PAUSE_MS;
        logger.warn(`[BackgroundVerificationService] The vision model cannot work now (${error}); face checks wait ${ENGINE_UNABLE_PAUSE_MS / 60_000} minutes.`);
    }

    private noteNoAnswer(faceId: number, error: RequestNotAnswered): void {
        if (error.reason !== 'timeout') return; // closing or engine gone: the face is simply still pending
        if (this.timeouts.record(faceId)) {
            logger.warn(`[BackgroundVerificationService] Face ${faceId} timed out repeatedly; skipped until the next start.`);
        }
    }

    private noteFailedCheck(face: CheckableFace, error: unknown): void {
        const faceId = face.id;
        logger.error(`[BackgroundVerificationService] Error processing face ${faceId}:`, error);
        if (!this.fileExists(face.file_path)) {
            // e.g. the photo's drive is not connected: not held against the face, which is asked about after a restart
            this.timeouts.setAside(faceId);
            return;
        }
        const attempts = FaceRepository.incrementVerificationAttempts(faceId);
        if (attempts >= MAX_VERIFICATION_ATTEMPTS) {
            logger.warn(`[BackgroundVerificationService] Face ${faceId} could not be checked (${attempts} attempts); left unconfirmed.`);
        }
    }

    private acceptAsHuman(face: CheckableFace, demographics?: { gender?: string; age?: number }): void {
        getDB().transaction(() => {
            FaceRepository.updateFaceEntityType(face.id, 'human');
            if (demographics) FaceRepository.updateFaceDemographics(face.id, demographics);
        })();
        this.notifyPhotoChanged(face.photo_id);
    }

    /** Runs the face detector inside the box; a box with several people is also tried at a smaller scale. */
    private async findFacesInBox(face: CheckableFace, box: Box, isMultiFace: boolean) {
        const options = { orientation: 1, detThreshold: 0.5 };
        const region = await pythonProvider.detectFacesInRegion(face.file_path, box, options, BACKGROUND);
        // [Phase 58 Fix] The smaller scale (640) handles large, close faces better
        if (region.error || !isMultiFace || region.faceCount > 1) return region;

        logger.info(`[BackgroundVerificationService] Face ${face.id} multi-face check failed at default scale. Retrying with low-res scale (640)...`);
        const lowRes = await pythonProvider.detectFacesInRegion(face.file_path, box, { ...options, detSize: [640, 640] }, BACKGROUND);
        return lowRes.faceCount > region.faceCount ? lowRes : region;
    }

    /** Replaces a box holding several people with one face each, all in one step. */
    private splitFace(original: CheckableFace, detected: DetectedFace[]): void {
        getDB().transaction(() => {
            FaceRepository.markFaceAsRejected(original.id);
            this.createSplitFaces(original, detected);
        })();
    }

    /**
     * Phase 104: Ask the VLM about orphaned faces.
     * Orphans are human-confirmed faces that completed bucketing but were never
     * matched to any person or bucket — potential cartoon/object false positives.
     * A "no" is saved as a suggestion; either answer marks the face as asked.
     */
    private async processOrphanedFaces(): Promise<void> {
        const orphans = FaceRepository.getOrphanedFaces(BATCH_SIZE + this.orphanFailures.setAsideCount)
            .filter(face => !this.orphanFailures.isSetAside(face.id));

        if (orphans.length === 0) {
            return;
        }

        logger.info(`[BackgroundVerificationService] Verifying ${orphans.length} orphaned faces`);

        for (const face of orphans) {
            if (this.mustPause()) break;

            try {
                const result = await pythonProvider.verifyFace(face.file_path, toCorners(JSON.parse(face.box_json)), BACKGROUND);

                if (result.error) {
                    this.failOrPause(result.error);
                } else if (result.is_face === false) {
                    this.suggestOrphan(face.id);
                    logger.info(`[BackgroundVerificationService] Orphan face ${face.id} suggested as not a face (VLM: ${result.reason})`);
                } else {
                    // Mark as checked so it doesn't re-enter the orphan queue next cycle
                    FaceRepository.incrementVerificationAttempts(face.id);
                    logger.debug(`[BackgroundVerificationService] Orphan face ${face.id} confirmed by VLM, marked as checked`);
                }

                await this.sleep(100);
            } catch (e) {
                if (e instanceof RequestNotAnswered) {
                    if (e.reason === 'timeout') this.orphanFailures.record(face.id);
                    break;
                }
                logger.error(`[BackgroundVerificationService] Error processing orphan face ${face.id}:`, e);
                this.orphanFailures.record(face.id);
            }
        }
    }

    /** The suggestion and "asked" are saved together. */
    private suggestOrphan(faceId: number): void {
        getDB().transaction(() => {
            CheckSuggestionRepository.record(faceId, new Date().toISOString());
            FaceRepository.incrementVerificationAttempts(faceId);
        })();
    }

    /**
     * [Phase 58 Part 3] Create new face records from split multi-face box.
     * Inserts individual faces detected within a multi-face region.
     * [Phase 75 Fix] Now checks for overlap with existing faces to prevent duplicates.
     */
    private createSplitFaces(originalFace: CheckableFace, detectedFaces: DetectedFace[]): void {
        const db = getDB();

        // [Phase 75] Get existing faces in this photo to check for duplicates
        const existingFaces = FaceRepository.getFacesByPhoto(originalFace.photo_id);
        type BoxType = { x: number; y: number; width: number; height: number };
        const existingBoxes = existingFaces
            .filter((f: { id: number; is_ignored?: number; box_json: string }) => f.id !== originalFace.id && !f.is_ignored) // Exclude original and ignored faces
            .map((f: { box_json: string }) => {
                try {
                    return JSON.parse(f.box_json) as BoxType;
                } catch {
                    return null;
                }
            })
            .filter((b: BoxType | null): b is BoxType => b !== null);

        const insertStmt = db.prepare(`
            INSERT INTO faces(
                photo_id, person_id, descriptor, box_json, blur_score,
                is_reference, confidence_tier, suggested_person_id, match_distance,
                pose_yaw, pose_pitch, pose_roll, face_quality,
                session_folder, session_date, needs_bucketing,
                assignment_source, is_confirmed, estimated_age, gender,
                entity_type, score, verification_attempts, embedding_norm
            )
            VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        let insertedCount = 0;
        let skippedCount = 0;

        for (const detectedFace of detectedFaces) {
            // [Phase 75] Check if this face overlaps significantly with an existing face
            const newBox = detectedFace.box;
            let isDuplicate = false;

            for (const existingBox of existingBoxes) {
                // Calculate IoMin (containment metric)
                const x1 = Math.max(newBox.x, existingBox.x);
                const y1 = Math.max(newBox.y, existingBox.y);
                const x2 = Math.min(newBox.x + newBox.width, existingBox.x + existingBox.width);
                const y2 = Math.min(newBox.y + newBox.height, existingBox.y + existingBox.height);

                const interArea = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
                const newArea = newBox.width * newBox.height;
                const existingArea = existingBox.width * existingBox.height;
                const minArea = Math.min(newArea, existingArea);

                const ioMin = minArea > 0 ? interArea / minArea : 0;

                // If >50% overlap, it's likely a duplicate of an existing face
                if (ioMin > 0.5) {
                    logger.info(`[BackgroundVerificationService] Skipping duplicate split face: IoMin=${ioMin.toFixed(2)} with existing face`);
                    isDuplicate = true;
                    break;
                }
            }

            if (isDuplicate) {
                skippedCount++;
                continue;
            }

            // Convert embedding to Buffer if present
            let descriptorBuffer = null;
            if (detectedFace.embedding && detectedFace.embedding.length > 0) {
                descriptorBuffer = Buffer.from(new Float32Array(detectedFace.embedding).buffer);
            }

            const insertParams = [
                originalFace.photo_id,
                null, // person_id (unassigned)
                descriptorBuffer,
                JSON.stringify(detectedFace.box),
                null, // blur_score (will be calculated later if needed)
                0, // is_reference
                'unknown', // confidence_tier
                null, // suggested_person_id
                null, // match_distance
                null, // pose_yaw
                null, // pose_pitch
                null, // pose_roll
                null, // face_quality
                null, // session_folder
                null, // session_date
                1, // needs_bucketing (yes, needs clustering)
                'split_multiface', // assignment_source (Phase 58)
                0, // is_confirmed
                null, // estimated_age
                null, // gender
                'human', // entity_type (detector confirmed these are faces)
                detectedFace.score, // detection score
                0, // verification_attempts
                embeddingNorm(descriptorBuffer),
            ];

            insertStmt.run(...insertParams);
            insertedCount++;
            logger.debug(`[BackgroundVerificationService] Created split face from original face ${originalFace.id}`);
        }

        if (skippedCount > 0) {
            logger.info(`[BackgroundVerificationService] Split complete: ${insertedCount} new faces created, ${skippedCount} duplicates skipped`);
        }
    }

    /**
     * Notify frontend that a photo's face data has changed.
     * Triggers UI refresh in PhotoDetail view.
     */
    private notifyPhotoChanged(photoId: number) {
        BrowserWindow.getAllWindows().forEach(win => {
            if (!win.isDestroyed()) {
                win.webContents.send('background-verification-result', { photoId });
            }
        });
    }

    private sleep(ms: number): Promise<void> {
        return this.sleeper.sleep(ms);
    }
}
