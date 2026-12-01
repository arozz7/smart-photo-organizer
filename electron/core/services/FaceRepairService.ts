/**
 * Reads the faces described by the removed second model again with the main model, one photo at a time, after the user
 * has started it. Each photo is saved whole or not at all, so it can be paused or the app closed at any moment.
 */
import logger from '../../logger';
import type { IService } from '../interfaces/IService';
import type { RepairedFace, RepairPhoto } from '../../data/repositories/EmbeddingRepairRepository';
import { BackgroundLoop } from './BackgroundLoop';
import { isEngineUnable } from './engineUnable';
import { FailureCounter } from './FailureCounter';
import { RecentPace } from './recentPace';

export interface ReembedReply {
    success: boolean;
    error?: string;
    faces: { faceId: number; descriptor: number[] | null }[];
}

export interface FaceRepairDeps {
    counts(): { waiting: number; skipped: number };
    nextPhoto(): RepairPhoto | null;
    save(repaired: RepairedFace[], notRead: number[]): void;
    clearSkips(): void;
    pendingPeople(): number[];
    clearPendingPerson(personId: number): void;
    recalculatePerson(personId: number): Promise<unknown>;
    isRegrouped(): boolean;
    /** Sends the repaired faces that are in no group back to grouping; returns how many. */
    regroup(): number;
    clearRegrouped(): void;
    isIndexStale(): boolean;
    clearIndexStale(): void;
    rebuildIndex(): Promise<boolean>;
    reembed(photo: RepairPhoto): Promise<ReembedReply>;
    /** Whether the photo's file can be reached now (its drive may not be connected). */
    fileExists(filePath: string): Promise<boolean>;
    /** A scan or other AI work is running, or the app is closing. */
    isBusy(): boolean;
    backup(): Promise<unknown>;
    readFlag(key: string): string | null;
    writeFlag(key: string, value: string): void;
    now(): number;
}

export type FaceRepairState = 'off' | 'running' | 'waiting' | 'retrying';

export interface FaceRepairStatus {
    state: FaceRepairState;
    /** Faces still to be read. */
    waiting: number;
    /** Faces that could not be read; starting again offers them again. */
    skipped: number;
    /** Faces handled since the repair was started or the app opened. */
    done: number;
    secondsLeft: number | null;
    /** Why the repair stopped or could not start. */
    error: string | null;
}

const SWITCH_KEY = 'face_repair';
const BACKUP_KEY = 'face_repair_backup';
const RETRY_MS = 60_000;
const NEXT_PHOTO_MS = 200;
const LOOK_AGAIN_MS = 5_000;
const STARTUP_MS = 20_000;
/** Saved faces are nearly always found again, so this many photos in a row without one mean something is wrong. */
const PHOTOS_WITHOUT_A_FACE = 8;

export class FaceRepairService implements IService {
    private readonly loop: BackgroundLoop;
    private readonly failures = new FailureCounter();
    private readonly pace = new RecentPace();
    private done = 0;
    private withoutAFace = 0;
    private retryAt = 0;
    private starting = false;
    private worked = false;
    private error: string | null = null;

    constructor(private readonly deps: FaceRepairDeps) {
        this.loop = new BackgroundLoop(() => this.step(), () => (this.worked ? NEXT_PHOTO_MS : LOOK_AGAIN_MS), STARTUP_MS);
    }

    start(): void {
        this.loop.start();
    }

    stop(): Promise<void> {
        return this.loop.stop();
    }

    /** Backs the library up (once until the repair finishes), then switches the repair on. */
    async startRepair(): Promise<{ success: boolean; error?: string }> {
        if (this.starting || this.isOn()) return { success: true };
        this.starting = true;
        try {
            if (this.deps.readFlag(BACKUP_KEY) !== 'made') {
                await this.deps.backup();
                this.deps.writeFlag(BACKUP_KEY, 'made');
            }
            // Only once nothing else is waiting: a resumed repair must get past the photos it set aside.
            if (this.deps.counts().waiting === 0) this.deps.clearSkips();
            this.deps.clearRegrouped();
            this.deps.writeFlag(SWITCH_KEY, 'on');
            this.done = 0;
            this.withoutAFace = 0;
            this.retryAt = 0;
            this.error = null;
            this.pace.clear();
            this.loop.wake();
            return { success: true };
        } catch (error) {
            logger.error(`[FaceRepairService] The repair could not start: ${String(error)}`);
            this.error = `Could not start: ${error instanceof Error ? error.message : String(error)}`;
            return { success: false, error: this.error };
        } finally {
            this.starting = false;
        }
    }

    pauseRepair(): void {
        this.deps.writeFlag(SWITCH_KEY, 'off');
        this.loop.wake();
    }

    getStatus(): FaceRepairStatus {
        const { waiting, skipped } = this.deps.counts();
        const state = this.state();
        const perFace = this.pace.secondsPerItem();
        const secondsLeft = state === 'running' && perFace !== null ? Math.round(perFace * waiting) : null;
        return { state, waiting, skipped, done: this.done, secondsLeft, error: this.error };
    }

    /** One round of work: at most one photo. Never throws. */
    async step(): Promise<void> {
        this.worked = false;
        try {
            await this.updatePeople();
            if (!this.isOn()) {
                this.regroupIfFinished();
                return await this.updateIndex();
            }
            if (this.deps.isBusy() || this.deps.now() < this.retryAt) return;
            const photo = this.deps.nextPhoto();
            if (!photo) {
                await this.updateIndex();
                this.deps.writeFlag(SWITCH_KEY, 'off');
                this.deps.writeFlag(BACKUP_KEY, '');
                logger.info('[FaceRepairService] Finished.');
                return;
            }
            await this.repair(photo);
            this.worked = true;
        } catch (error) {
            logger.warn(`[FaceRepairService] Trying again in a minute: ${String(error)}`);
            this.retryAt = this.deps.now() + RETRY_MS;
        }
    }

    private isOn(): boolean {
        return this.deps.readFlag(SWITCH_KEY) === 'on';
    }

    private state(): FaceRepairState {
        if (!this.isOn()) return 'off';
        if (this.deps.isBusy()) return 'waiting';
        return this.deps.now() < this.retryAt ? 'retrying' : 'running';
    }

    private async repair(photo: RepairPhoto): Promise<void> {
        const everyFace = photo.faces.map(face => face.id);
        // A missing file says nothing about the engine, so it does not count towards pausing.
        if (!(await this.deps.fileExists(photo.filePath))) return this.finishPhoto([], everyFace);

        let reply: ReembedReply;
        try {
            reply = await this.deps.reembed(photo);
            if (!reply.success && reply.error !== 'image_load_failed') throw new Error(reply.error ?? 'The engine gave no result');
        } catch (error) {
            if (!isEngineUnable(error) && this.failures.record(photo.photoId)) return this.finishReadPhoto([], everyFace);
            throw error;
        }
        if (!reply.success) return this.finishReadPhoto([], everyFace);

        const repaired = reply.faces.filter((face): face is RepairedFace => face.descriptor !== null);
        const found = new Set(repaired.map(face => face.faceId));
        this.finishReadPhoto(repaired, everyFace.filter(id => !found.has(id)));
    }

    /** Saves a photo whose file was there, and pauses when too many in a row gave nothing. */
    private finishReadPhoto(repaired: RepairedFace[], notRead: number[]): void {
        this.finishPhoto(repaired, notRead);
        this.withoutAFace = repaired.length > 0 ? 0 : this.withoutAFace + 1;
        if (this.withoutAFace < PHOTOS_WITHOUT_A_FACE) return;
        this.error = `Paused: no saved face could be read in ${PHOTOS_WITHOUT_A_FACE} photos in a row. Check the app log, then start again.`;
        logger.error(`[FaceRepairService] ${this.error}`);
        this.pauseRepair();
    }

    private finishPhoto(repaired: RepairedFace[], notRead: number[]): void {
        this.deps.save(repaired, notRead);
        this.done += repaired.length + notRead.length;
        this.pace.record(repaired.length + notRead.length, this.deps.now());
    }

    /** Once for each finished repair, also one an earlier version finished. A library never repaired has no switch. */
    private regroupIfFinished(): void {
        if (this.deps.readFlag(SWITCH_KEY) === null || this.deps.isRegrouped() || this.deps.counts().waiting > 0) return;
        logger.info(`[FaceRepairService] Sent ${this.deps.regroup()} faces back to grouping.`);
    }

    private async updatePeople(): Promise<void> {
        for (const personId of this.deps.pendingPeople()) {
            await this.deps.recalculatePerson(personId);
            this.deps.clearPendingPerson(personId);
        }
    }

    /** The search index does not notice by itself that stored descriptions changed. */
    private async updateIndex(): Promise<void> {
        if (!this.deps.isIndexStale() || this.deps.isBusy() || this.deps.now() < this.retryAt) return;
        if (await this.deps.rebuildIndex()) this.deps.clearIndexStale();
        else this.retryAt = this.deps.now() + RETRY_MS;
    }
}
