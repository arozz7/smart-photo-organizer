import { AppStateRepository } from '../../data/repositories/AppStateRepository';
import { ContextualMatchingService } from './ContextualMatchingService';
import { IService } from '../interfaces/IService';
import { Sleeper } from './Sleeper';
import logger from '../../logger';

/**
 * BackgroundPropagationService
 *
 * Runs contextual label propagation (temporal + spatial) in the background
 * when the app is idle — no active scan, no AI queue.
 *
 * Lifecycle:
 *  - Starts after a short delay (lets UI settle).
 *  - Runs one full library-wide propagation pass, then sleeps.
 *  - Re-runs every RERUN_INTERVAL_MS to pick up newly confirmed faces.
 *  - Pauses completely when a scan or AI job is active.
 */
export class BackgroundPropagationService implements IService {
    private isRunning = false;
    private shouldStop = false;
    private loopDone: Promise<void> = Promise.resolve();
    private readonly sleeper = new Sleeper();

    private readonly startupDelayMs = 30_000;   // 30 s after app start
    private readonly idleCheckMs = 10_000;      // poll interval when idle
    private readonly rerunIntervalMs = 3_600_000; // re-run once per hour

    private lastRunAt = 0;
    private passRunning = false;

    private yield(): Promise<void> {
        return new Promise(resolve => setImmediate(resolve));
    }

    private sleep(ms: number): Promise<void> {
        return this.sleeper.sleep(ms);
    }

    /** For the Queues page: whether a pass is in progress (one runs about once an hour). */
    isPassRunning(): boolean {
        return this.passRunning;
    }

    start(): void {
        if (this.isRunning) return;
        this.isRunning = true;
        this.shouldStop = false;
        this.sleeper.reset();
        this.loopDone = this.loop();
        logger.info('[BackgroundPropagationService] Started.');
    }

    async stop(): Promise<void> {
        if (!this.isRunning) return;
        this.shouldStop = true;
        logger.info('[BackgroundPropagationService] Stop requested.');
        this.sleeper.cancel();
        await this.loopDone;
    }

    private async loop(): Promise<void> {
        await this.sleep(this.startupDelayMs); // let the UI settle first
        while (!this.shouldStop) {
            try {
                if (AppStateRepository.isShutdownRequested()) break;

                // Yield when a scan or AI queue is active
                if (AppStateRepository.isScanActive() || AppStateRepository.isAIProcessingActive()) {
                    await this.sleep(this.idleCheckMs);
                    continue;
                }

                const now = Date.now();
                if (now - this.lastRunAt < this.rerunIntervalMs) {
                    await this.sleep(this.idleCheckMs);
                    continue;
                }

                logger.info('[BackgroundPropagationService] Running contextual propagation pass...');
                await this.yield();

                this.passRunning = true;
                let result: ReturnType<typeof ContextualMatchingService.batchPropagateForLibrary>;
                try {
                    result = ContextualMatchingService.batchPropagateForLibrary();
                } finally {
                    this.passRunning = false;
                }
                this.lastRunAt = Date.now();

                if (result.disabled) {
                    logger.info('[BackgroundPropagationService] Pass skipped: silent assignment is off (reviewed suggestions are planned).');
                    await this.sleep(this.idleCheckMs);
                    continue;
                }

                logger.info(
                    { propagated: result.propagated, skipped: result.skipped },
                    '[BackgroundPropagationService] Pass complete.'
                );
            } catch (err) {
                logger.error({ err }, '[BackgroundPropagationService] Loop error');
            }

            await this.sleep(this.idleCheckMs);
        }

        this.isRunning = false;
        logger.info('[BackgroundPropagationService] Stopped.');
    }
}
