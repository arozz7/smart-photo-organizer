import { getDB } from '../../db';
import { BACKGROUND } from '../interfaces/IAIProvider';
import { isSuggestible } from './suggestionEligibility';
import { getAISettings } from '../../store';
import { FaceRepository } from '../../data/repositories/FaceRepository';
import { FaceRemovalRepository } from '../../data/repositories/FaceRemovalRepository';
import { PersonRepository } from '../../data/repositories/PersonRepository';
import { AppStateRepository } from '../../data/repositories/AppStateRepository';
import { BucketRepository } from '../../data/repositories/BucketRepository';
import { FaceService } from './FaceService';
import { ConfigService } from './ConfigService';
import { PythonAIProvider } from '../../infrastructure/PythonAIProvider';
import logger from '../../logger';

import { IService } from '../../core/interfaces/IService';
import { Sleeper } from './Sleeper';
import { RequestNotAnswered } from '../interfaces/RequestNotAnswered';
import { describeGrouping, type GroupingBlocker, type GroupingStatus } from './groupingStatus';
import { RecentPace } from './recentPace';

/**
 * Service managing background face bucketing process.
 * 
 * Responsibilities:
 * 1. Monitors `needs_bucketing` queue.
 * 2. Processes faces in batches (Pass 1: Suggestions, Pass 2: Discovery).
 * 3. Respects scanning state (pauses during active scans).
 * 4. Manages lifecycle flags and checkpoints.
 *
 * A face leaves the queue only when it was matched or the engine grouped it; each batch's changes are saved in one step,
 * together with the count of faces grouped in this run. A run ends when nothing is left that can be grouped.
 * When grouping does not happen (closing, engine error or timeout) the faces stay queued and are tried again.
 */
export class BackgroundBucketingService implements IService {
    private isRunning = false;
    private shouldStop = false;
    private aiProvider: PythonAIProvider;
    // Smaller batch size to allow more frequent yields
    private batchSize = 50;
    private loopIntervalMs = 5000;  // Check interval when idle
    private busyIntervalMs = 2000;  // Longer pause between batches to avoid blocking
    private startupDelayMs = 10000; // Wait 10 seconds after app start before processing
    private discoveryRetryDelayMs = 60_000;
    private repeatedFailureDelayMs = 30 * 60_000; // after three failures in a row
    private discoveryFailures = 0;
    private discoveryRetryAt = 0;
    private readonly pace = new RecentPace();
    /** Faces counted as waiting that the queue does not hand out (they hold no face data). */
    private ungroupable = 0;

    /**
     * Yield to event loop to allow IPC handlers to process.
     * This prevents the background service from blocking UI operations.
     */
    private yield(): Promise<void> {
        return new Promise(resolve => setImmediate(resolve));
    }

    constructor(aiProvider: PythonAIProvider) {
        this.aiProvider = aiProvider;
    }

    private loopDone: Promise<void> = Promise.resolve();
    private readonly sleeper = new Sleeper();

    /**
     * Start the service loop.
     */
    start() {
        if (this.isRunning) return;
        this.isRunning = true;
        this.shouldStop = false;
        this.sleeper.reset();
        this.loopDone = this.loop();
        logger.info('[BackgroundBucketingService] Started.');
    }

    /**
     * Stop the service gracefully: any wait ends at once, and the promise resolves when the loop has exited.
     */
    async stop(): Promise<void> {
        if (!this.isRunning) return;

        this.shouldStop = true;
        logger.info('[BackgroundBucketingService] Stop requested.');
        this.sleeper.cancel();
        await this.loopDone;
    }

    /** How far the current run has got. */
    getStatus(): GroupingStatus {
        return describeGrouping({
            done: AppStateRepository.getGroupingRunDone(),
            remaining: BucketRepository.countFacesAwaitingGrouping() - this.ungroupable,
            waitingFor: this.waitingFor(),
            retryAt: this.discoveryRetryAt,
            secondsPerFace: this.pace.secondsPerItem(),
            now: Date.now(),
        });
    }

    private waitingFor(): GroupingBlocker | null {
        if (AppStateRepository.isScanActive() || AppStateRepository.isAIProcessingActive()) return 'scan';
        return AppStateRepository.isRecheckActive() ? 'recheck' : null;
    }

    /** Nothing is left that can be grouped: faces that arrive from now on start a new run. */
    private endRun(): void {
        this.ungroupable = BucketRepository.countFacesAwaitingGrouping();
        if (AppStateRepository.getGroupingRunDone() !== 0) AppStateRepository.setGroupingRunDone(0);
        this.pace.clear();
    }

    private async loop() {
        // Delay startup to let UI initialize first
        await this.sleep(this.startupDelayMs);
        while (!this.shouldStop) {
            try {
                // 1. Check Shutdown Request
                if (AppStateRepository.isShutdownRequested()) {
                    logger.info('[BackgroundBucketingService] Shutdown requested via AppState. Exiting loop.');
                    break;
                }

                // 2. Check Active Scan OR Active AI Queue - yield to intensive operations
                if (AppStateRepository.isScanActive() || AppStateRepository.isAIProcessingActive()) {
                    await this.sleep(this.loopIntervalMs);
                    continue;
                }

                // 3. Check if there's work to do (dirty flag or recheck mode)
                const isRecheckMode = AppStateRepository.isRecheckActive();
                const isDirty = AppStateRepository.isBucketingDirty();
                let hasPending = false;

                // If not strictly dirty, check if we actually have pending items (failsafe)
                if (!isRecheckMode && !isDirty) {
                    hasPending = FaceRepository.getFacesNeedingBucketingCount() > 0;
                }

                if (!isRecheckMode && !isDirty && !hasPending) {
                    // No work signaled - sleep and wait for trigger
                    this.endRun();
                    await this.sleep(this.loopIntervalMs);
                    continue;
                }

                // 4. Clear dirty flag before processing (prevents redundant cycles)
                if (isDirty) {
                    AppStateRepository.clearBucketingDirty();
                }

                // 5. Process Batch
                let processedCount = 0;

                if (isRecheckMode) {
                    // Self-heal: Ensure total is set (for resuming legacy state)
                    if (AppStateRepository.getRecheckTotal() === 0) {
                        const recheckable = FaceRemovalRepository.countRecheckable();
                        if (recheckable > 0) {
                            AppStateRepository.setRecheckTotal(recheckable);
                            logger.info(`[BackgroundBucketingService] Self-healed recheck total to ${recheckable}`);
                        }
                    }
                    processedCount = await this.processRecheckBatch();
                } else {
                    processedCount = await this.processNextBatch();
                }

                // 6. Sleep strategy
                if (processedCount > 0) {
                    // More work may be available - set dirty to continue
                    AppStateRepository.markBucketingDirty();
                    await this.sleep(this.busyIntervalMs);
                } else {
                    // No more faces to process - wait for next trigger
                    await this.sleep(this.loopIntervalMs);
                }

            } catch (error) {
                logger.error('[BackgroundBucketingService] Error in loop:', error);
                await this.sleep(this.loopIntervalMs);
            }
        }
        this.isRunning = false;
        logger.info('[BackgroundBucketingService] Stopped.');
    }

    private async processRecheckBatch(): Promise<number> {
        const offset = AppStateRepository.getRecheckOffset();
        const faces = FaceRepository.getIgnoredFacesForBucketing(this.batchSize, offset);

        if (faces.length === 0) {
            logger.info('[BackgroundBucketingService] Ignored Face Re-check complete.');
            AppStateRepository.setRecheckActive(false);
            AppStateRepository.setRecheckOffset(0);
            return 0;
        }

        logger.info(`[BackgroundBucketingService] Re-checking batch of ${faces.length} ignored faces.`);

        // Pass 1: Suggestions only
        const suggestions: { faceId: number, personId: number, distance: number }[] = [];

        // Fetch candidates (could optimize to cache across loops)
        const peopleCandidates = PersonRepository.getPeopleWithDescriptors();
        const settings = getAISettings();
        const threshold = settings.faceSimilarityThreshold ?? 0.65;

        let processedCount = 0;
        for (const face of faces) {
            // Check interrupts
            if (AppStateRepository.isScanActive() || AppStateRepository.isAIProcessingActive()) {
                logger.info('[BackgroundBucketingService] Re-check batch interrupted.');
                break;
            }

            if (!face.descriptor) {
                processedCount++;
                continue;
            }

            const match = FaceService.matchAgainstCentroids(
                Array.from(face.descriptor),
                peopleCandidates,
                threshold,
                face.entity_type || 'human'
            );

            if (match) {
                suggestions.push({
                    faceId: face.id,
                    personId: match.personId,
                    distance: match.distance
                });
            }

            processedCount++;
        }

        // The matches and the new offset are saved together, so a batch is never half-counted.
        // is_ignored remains 1, so the face still matches the re-check query and a simple offset works.
        getDB().transaction(() => {
            if (suggestions.length > 0) this.processSuggestions(suggestions);
            AppStateRepository.setRecheckOffset(offset + processedCount);
        })();

        return processedCount;
    }

    private lastBatchIds: string = '';

    private async processNextBatch(): Promise<number> {
        if (Date.now() < this.discoveryRetryAt) return 0; // grouping failed a moment ago

        // Fetch queue
        const faces = FaceRepository.getFacesNeedingBucketing(this.batchSize, 0);
        if (faces.length === 0) {
            this.endRun();
            return 0;
        }

        // Loop Detection: Check if we are processing the exact same batch as last time
        const currentIds = faces.map(f => f.id).sort().join(',');
        if (this.lastBatchIds === currentIds && faces.length > 0) {
            logger.error(`[BackgroundBucketingService] Infinite loop detected. Batch of ${faces.length} faces (IDs: ${faces[0].id}...) came back unchanged. Trying it again after a wait.`);
            this.discoveryRetryAt = Date.now() + this.discoveryRetryDelayMs;
            this.lastBatchIds = ''; // so the next attempt runs it
            return 0;
        }
        this.lastBatchIds = currentIds;

        logger.info(`[BackgroundBucketingService] Processing batch of ${faces.length} faces.`);

        // Pass 1: Suggestion Bucketing
        // Match against existing named people (Centroids + Eras)
        const suggestions: { faceId: number, personId: number, distance: number }[] = [];
        const remainingFaces: typeof faces = [];

        // Fetch candidates once
        const peopleCandidates = PersonRepository.getPeopleWithDescriptors();
        // Per the plan's Distance Tiers:
        //   < 0.4: Auto-Assign (already done at scan time)
        //   0.4 - 0.8: Suggestion Bucket (Pass 1)
        //   > 0.8: Discovery Clustering (Pass 2)
        const suggestionThreshold = 0.8; // L2 distance - faces beyond this go to DBSCAN

        logger.info(`[BackgroundBucketingService] Pass 1: Matching ${faces.length} faces against ${peopleCandidates.length} named person centroids (threshold=${suggestionThreshold})`);
        // Faces with distance < suggestionThreshold go to Suggestion Buckets
        // Faces with distance >= suggestionThreshold go to Pass 2 (Discovery/DBSCAN)
        // Strict threshold for suggestions? Maybe loosen it for buckets?
        // Plan says: "If distance < threshold, add to Suggestion Bucket"

        let processedCount = 0;
        for (let i = 0; i < faces.length; i++) {
            const face = faces[i];

            // Yield every 10 faces to allow IPC handlers to process
            if (i > 0 && i % 10 === 0) {
                await this.yield();
                // Check interrupts during batch
                if (AppStateRepository.isScanActive() || AppStateRepository.isAIProcessingActive()) {
                    logger.info('[BackgroundBucketingService] Interrupted by active processing. Aborting batch.');
                    break;
                }
            }

            if (!face.descriptor) {
                // If no descriptor, we cannot bucket it. Mark as processed.
                this.saveGrouped(1, () => FaceRepository.setNeedsBucketing([face.id], false));
                processedCount++;
                continue;
            }

            // A face turned away from the camera has no features the match could rely on: it is grouped with look-alikes instead.
            if (!isSuggestible(face.pose_yaw)) {
                remainingFaces.push(face);
                processedCount++;
                continue;
            }

            // Convert Buffer to number[] - CRITICAL: Must use Float32Array, not just Array.from
            const descriptorArr = Array.from(
                new Float32Array(face.descriptor.buffer, face.descriptor.byteOffset, face.descriptor.byteLength / 4)
            );

            // Re-use FaceService matching logic
            const match = FaceService.matchAgainstCentroids(
                descriptorArr,
                peopleCandidates,
                suggestionThreshold,
                face.entity_type || 'human'
            );

            if (match) {
                suggestions.push({
                    faceId: face.id,
                    personId: match.personId,
                    distance: match.distance
                });
            } else {
                remainingFaces.push(face);
            }

            processedCount++;
        }

        logger.info(`[BackgroundBucketingService] Pass 1 complete: ${suggestions.length} suggestions, ${remainingFaces.length} remaining for Pass 2`);

        // Commit Suggestions
        if (suggestions.length > 0) {
            this.saveGrouped(suggestions.length, () => this.processSuggestions(suggestions));
        }

        // Pass 2: Discovery Bucketing (DBSCAN)
        if (remainingFaces.length > 0 && !(await this.processDiscovery(remainingFaces))) {
            processedCount -= remainingFaces.length; // still queued
            this.lastBatchIds = '';
        }

        if (processedCount > 0) this.pace.record(processedCount, Date.now());
        if (BucketRepository.countFacesAwaitingGrouping() === 0) this.endRun();

        return processedCount;
    }

    private processSuggestions(suggestions: { faceId: number, personId: number, distance: number }[]) {
        // Group by personId
        const byPerson = new Map<number, number[]>();
        for (const s of suggestions) {
            if (!byPerson.has(s.personId)) byPerson.set(s.personId, []);
            byPerson.get(s.personId)?.push(s.faceId);
        }

        getDB().transaction(() => {
            for (const [personId, faceIds] of byPerson) {
                // Phase 40: Auto-Assign instead of creating Suggestion Buckets
                // This streamlines the workflow by skipping the "Suggestions" tab review.
                // Centroid protection (is_confirmed = 0) ensures these don't pollute the model until verified.
                FaceRepository.assignFacesToPerson(faceIds, personId, {
                    assignment_source: 'auto_suggestion',
                    is_confirmed: false
                });
                logger.info(`[BackgroundBucketingService] Auto-assigned ${faceIds.length} faces to Person ${personId}`);
            }
        })();
    }

    /** Groups faces that matched nobody. Returns false, having changed nothing, when they could not be grouped. */
    private async processDiscovery(faces: { id: number, descriptor: Buffer | null, pose_yaw?: number | null }[]): Promise<boolean> {
        // [Phase 106] Lever 2: pass pose_yaw so Python can skip high-yaw cluster seeds
        const { strictFalsePositiveMode } = ConfigService.getAdvancedFaceSettings();
        const anchorOnlyFrontal = strictFalsePositiveMode ?? false;

        // Prepare for DBSCAN - CRITICAL: Must use Float32Array, not just Array.from
        const pyFaces = faces.map(f => ({
            id: f.id,
            descriptor: Array.from(
                new Float32Array(f.descriptor!.buffer, f.descriptor!.byteOffset, f.descriptor!.byteLength / 4)
            ),
            pose_yaw: f.pose_yaw ?? null
        }));

        try {
            // Call Python DBSCAN
            // eps is cosine distance, converted to Euclidean in Python: L2 = sqrt(2 * cosine)
            // 0.17 cosine -> ~0.58 Euclidean - targeting just below min observed distance
            const eps = 0.17;
            const minSamples = 2; // Low to catch small groups

            const result = await this.aiProvider.clusterFaces(pyFaces, eps, minSamples, anchorOnlyFrontal, undefined, BACKGROUND);

            // Python returns { clusters: [[id1, id2], [id3, id4]], singles: [...] }
            if (!Array.isArray(result?.clusters)) throw new Error('The answer holds no groups');

            const clusters = result.clusters as number[][];
            // With no group at all, every face of the batch was looked at and belongs to none.
            const singles = clusters.length === 0 ? faces.map(f => f.id) : (result.singles || []) as number[];

            logger.info(`[BackgroundBucketingService] Cluster result: ${clusters.length} clusters, ${singles.length} singles`);
            this.saveGroups(clusters, singles);
            this.discoveryFailures = 0;
            return true;
        } catch (error) {
            this.noteDiscoveryFailure(error);
            return false;
        }
    }

    /** Creates a bucket for each group and marks the faces that belong to none, all in one step. */
    private saveGroups(clusters: number[][], singles: number[]): void {
        this.saveGrouped(clusters.flat().length + singles.length, () => {
            for (const faceIds of clusters) {
                const bucketId = BucketRepository.createBucket({ bucketType: 'discovery' });
                FaceRepository.assignToBucket(faceIds, bucketId);
                BucketRepository.updateFaceCount(bucketId);
            }
            if (singles.length > 0) FaceRepository.setNeedsBucketing(singles, false);
        });
    }

    /** Saves what became of some faces together with the run's count, so progress never differs from what was saved. */
    private saveGrouped(faces: number, save: () => void): void {
        getDB().transaction(() => {
            save();
            AppStateRepository.setGroupingRunDone(AppStateRepository.getGroupingRunDone() + faces);
        })();
    }

    private noteDiscoveryFailure(error: unknown): void {
        // Closing or no engine: not a failure of this batch, it is simply still queued.
        if (error instanceof RequestNotAnswered && error.reason !== 'timeout') {
            this.discoveryRetryAt = Date.now() + this.discoveryRetryDelayMs;
            return;
        }
        this.discoveryFailures++;
        const delay = this.discoveryFailures >= 3 ? this.repeatedFailureDelayMs : this.discoveryRetryDelayMs;
        this.discoveryRetryAt = Date.now() + delay;
        logger.error(`[BackgroundBucketingService] Discovery clustering failed; the faces stay queued, next try in ${delay / 1000} s:`, error);
    }

    private sleep(ms: number) {
        return this.sleeper.sleep(ms);
    }
}
