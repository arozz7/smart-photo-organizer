import type { PhotoEmbedding, PhotoToEmbed } from '../../data/repositories/PhotoEmbeddingRepository';
import { QuietGate } from './QuietGate';

export interface EmbeddingReply {
    /** `vector` is null for a photo that cannot be read. */
    results: { id: number; vector: Buffer | null }[];
    error?: string;
}

/** What the backfill needs from outside, so it can be tested without a database, the engine or a clock. */
export interface EmbeddingBackfillDeps {
    fetchBatch(skip: ReadonlySet<number>, limit: number): PhotoToEmbed[];
    embed(photos: PhotoToEmbed[]): Promise<EmbeddingReply>;
    save(embeddings: PhotoEmbedding[]): void;
    /** A scan or face analysis is running: indexing waits. */
    isBusy(): boolean;
    shouldAbort(): boolean;
    now(): number;
}

export type EmbeddingStepResult = 'indexed' | 'busy' | 'done' | 'no-model' | 'failed';

/** Small enough that a search waiting for the engine is answered soon. */
const BATCH_SIZE = 16;
/** Photos looked up at once: finding the next ones gets slower as the index fills, so it is not done for every batch. */
const LOOKUP_SIZE = 512;
const QUIET_BEFORE_START_MS = 10_000;

const DELAY_MS: Record<EmbeddingStepResult, number> = {
    indexed: 100,
    busy: 5_000,
    done: 5 * 60_000,
    'no-model': 60_000,
    failed: 10 * 60_000,
};

/**
 * Indexes photos for search by description, one batch per step, while nothing else is working. A photo that cannot be
 * read is not offered again until the next start; a batch the engine could not do stays for later.
 */
export class EmbeddingBackfill {
    private readonly unreadable = new Set<number>();
    private readonly gate: QuietGate;
    private waiting: PhotoToEmbed[] = [];
    /** Why the last attempt indexed nothing, or null. */
    problem: 'no-model' | 'failed' | null = null;

    constructor(
        private readonly deps: EmbeddingBackfillDeps,
        private readonly batchSize: number = BATCH_SIZE,
        quietMs: number = QUIET_BEFORE_START_MS,
    ) {
        this.gate = new QuietGate(quietMs, () => deps.now());
    }

    async step(): Promise<EmbeddingStepResult> {
        if (!this.gate.isQuiet(this.deps.shouldAbort() || this.deps.isBusy())) return 'busy';
        if (this.waiting.length === 0) this.waiting = this.deps.fetchBatch(this.unreadable, LOOKUP_SIZE);
        const photos = this.waiting.slice(0, this.batchSize);
        if (photos.length === 0) return 'done';

        const reply = await this.deps.embed(photos).catch((error: unknown): EmbeddingReply => ({ results: [], error: String(error) }));
        if (reply.error) {
            this.problem = reply.error === 'MODEL_MISSING' ? 'no-model' : 'failed';
            return this.problem;
        }
        this.problem = null;
        this.waiting.splice(0, photos.length);
        const embeddings: PhotoEmbedding[] = [];
        for (const { id, vector } of reply.results) {
            if (vector) embeddings.push({ photoId: id, vector });
            else this.unreadable.add(id);
        }
        this.deps.save(embeddings);
        return 'indexed';
    }

    delayMsAfter(result: EmbeddingStepResult): number {
        return DELAY_MS[result];
    }
}
