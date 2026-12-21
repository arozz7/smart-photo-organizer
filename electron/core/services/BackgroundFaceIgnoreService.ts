import { IService } from '../interfaces/IService';
import logger from '../../logger';

/** Everything the service needs from the outside, so it can be tested without a database or the AI engine. */
export interface BackgroundFaceIgnoreDeps {
    /** The setting "Ignore likely background faces automatically" (off unless the user turned it on). */
    isEnabled(): boolean;
    /** A scan or AI processing is running. */
    isBusy(): boolean;
    isShutdownRequested(): boolean;
    /** Ids of the faces the background check marks (the same check, with the same thresholds, as the button in Review > Single faces). */
    findLikelyBackgroundIds(): Promise<number[]>;
    /** Ignores those of the faces that still have no person and are not ignored or removed; returns how many it ignored. */
    ignoreUnnamed(ids: number[]): number;
}

/** Faces ignored per step; between steps the service checks again that nothing else has started. */
const BATCH_SIZE = 500;
const STARTUP_DELAY_MS = 60_000;
const CHECK_INTERVAL_MS = 30_000;
const FAILED_RETRY_MS = 10 * 60_000;

const nextTurn = () => new Promise<void>(resolve => setImmediate(resolve));

/**
 * Ignores the faces the background check marks as likely background, by itself, when the user asked for it (off by default).
 * It runs once after a scan has finished (and once when the setting is turned on), never while a scan or the AI queue works,
 * and stops between two batches when one starts. It only ignores faces without a person; an ignored face can be restored in
 * Set aside > Ignored, where these faces show as ignored by the background check.
 */
export class BackgroundFaceIgnoreService implements IService {
    private timer: NodeJS.Timeout | null = null;
    private running: Promise<void> | null = null;
    private started = false;
    private stopping = false;
    private wasEnabled = false;
    /** A scan ran (or the setting was just turned on) since the last pass, so a pass is due. */
    private due = false;
    private retryNotBeforeMs = 0;

    constructor(private readonly deps: BackgroundFaceIgnoreDeps, private readonly now: () => number = Date.now) {}

    start(): void {
        if (this.started) return;
        this.started = true;
        this.stopping = false;
        this.schedule(STARTUP_DELAY_MS);
    }

    async stop(): Promise<void> {
        this.stopping = true;
        this.started = false;
        if (this.timer) {
            clearTimeout(this.timer);
            this.timer = null;
        }
        await this.running;
    }

    private schedule(delayMs: number): void {
        if (this.stopping || !this.started) return;
        this.timer = setTimeout(() => {
            this.timer = null;
            this.running = this.checkOnce()
                .catch(error => logger.error({ error }, '[BackgroundFaceIgnoreService] Pass failed'))
                .finally(() => {
                    this.running = null;
                    this.schedule(CHECK_INTERVAL_MS);
                });
        }, delayMs);
    }

    /** One look at whether a pass is due, and the pass itself. Public so tests can run it without timers. */
    async checkOnce(): Promise<void> {
        if (this.deps.isShutdownRequested()) return;
        if (!this.deps.isEnabled()) {
            this.wasEnabled = false;
            this.due = false;
            return;
        }
        if (this.deps.isBusy()) {
            this.due = true; // a scan is running: a pass follows it
            return;
        }
        if (!this.wasEnabled) {
            this.wasEnabled = true;
            this.due = true; // just turned on: deal with what is already there
        }
        if (!this.due || this.now() < this.retryNotBeforeMs) return;

        this.due = false;
        let ignored = 0;
        try {
            const ids = await this.deps.findLikelyBackgroundIds();
            for (let start = 0; start < ids.length; start += BATCH_SIZE) {
                if (this.stopping || this.deps.isShutdownRequested() || this.deps.isBusy() || !this.deps.isEnabled()) {
                    this.due = true; // interrupted: finish on the next quiet check
                    break;
                }
                ignored += this.deps.ignoreUnnamed(ids.slice(start, start + BATCH_SIZE));
                await nextTurn();
            }
        } catch (error) {
            this.due = true;
            this.retryNotBeforeMs = this.now() + FAILED_RETRY_MS;
            logger.error({ error }, '[BackgroundFaceIgnoreService] Background check failed; trying again later');
            return;
        }
        if (ignored > 0) logger.info({ ignored }, '[BackgroundFaceIgnoreService] Ignored likely background faces');
    }
}
