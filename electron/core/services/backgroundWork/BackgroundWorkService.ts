import { describeJob, type JobFacts, type JobStatus } from './jobStatus';

/** One background job as the panel sees it: a name and a cheap way to read its facts. */
export interface JobSource {
    id: string;
    label: string;
    read(): JobFacts | Promise<JobFacts>;
}

export interface BackgroundWorkOptions {
    /** How long one job may take to answer before it is shown as unreadable. */
    timeoutMs?: number;
    warn?: (message: string) => void;
    now?: () => number;
}

const DEFAULT_TIMEOUT_MS = 2_000;
/** A job whose status takes longer than this to read is named in the log: reading runs on the thread that serves the window. */
const SLOW_READ_MS = 250;

/**
 * Collects the status of every background job for the Queues page. Jobs are read at the same time; one that fails or is
 * slow is shown as unreadable and never holds up the others. Holds no state and starts nothing.
 */
export class BackgroundWorkService {
    private readonly timeoutMs: number;
    private readonly warn: (message: string) => void;
    private readonly now: () => number;

    constructor(private readonly sources: readonly JobSource[], options: BackgroundWorkOptions = {}) {
        this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
        this.warn = options.warn ?? (() => undefined);
        this.now = options.now ?? Date.now;
    }

    async getWork(): Promise<JobStatus[]> {
        return Promise.all(this.sources.map(source => this.readOne(source)));
    }

    private async readOne(source: JobSource): Promise<JobStatus> {
        const startedAt = this.now();
        try {
            return describeJob(await this.withTimeout(source));
        } catch (error) {
            this.warn(`The status of ${source.id} could not be read: ${String(error)}`);
            return describeJob({
                id: source.id, label: source.label, enabled: true, remaining: null, blocker: null,
                unableReason: 'Its status could not be read', lastProblem: null, setAside: null, controls: [],
            });
        } finally {
            const tookMs = this.now() - startedAt;
            if (tookMs >= SLOW_READ_MS) this.warn(`The status of ${source.id} took ${tookMs} ms to read.`);
        }
    }

    private withTimeout(source: JobSource): Promise<JobFacts> {
        return new Promise<JobFacts>((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('timed out')), this.timeoutMs);
            Promise.resolve()
                .then(() => source.read())
                .then(resolve, reject)
                .finally(() => clearTimeout(timer));
        });
    }
}
