import type { IService } from '../interfaces/IService';
import logger from '../../logger';
import { BackgroundLoop } from './BackgroundLoop';
import { EmbeddingBackfill, type EmbeddingBackfillDeps, type EmbeddingStepResult } from './EmbeddingBackfill';

const STARTUP_DELAY_MS = 90_000;

/** Indexes photos for search by description, after scans and only while nothing else is working. */
export class BackgroundEmbeddingService implements IService {
    private lastResult: EmbeddingStepResult = 'busy';
    private readonly backfill: EmbeddingBackfill;
    private readonly loop = new BackgroundLoop(
        () => this.tick(),
        () => this.backfill.delayMsAfter(this.lastResult),
        STARTUP_DELAY_MS,
    );

    constructor(deps: EmbeddingBackfillDeps) {
        this.backfill = new EmbeddingBackfill(deps);
    }

    /** Why nothing is being indexed, or null. */
    get problem(): EmbeddingBackfill['problem'] {
        return this.backfill.problem;
    }

    start(): void {
        logger.info('[BackgroundEmbeddingService] Started.');
        this.loop.start();
    }

    async stop(): Promise<void> {
        await this.loop.stop();
    }

    private async tick(): Promise<void> {
        try {
            const result = await this.backfill.step();
            if (result === 'failed' && this.lastResult !== 'failed') logger.warn('[BackgroundEmbeddingService] The engine could not index a batch; trying again later.');
            this.lastResult = result;
        } catch (error) {
            logger.error('[BackgroundEmbeddingService] Step failed:', error);
            this.lastResult = 'failed';
        }
    }
}
