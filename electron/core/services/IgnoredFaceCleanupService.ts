/**
 * The one-off clean-up of ignored faces: removes (see `FaceRemovalRepository`) the ignored faces of the chosen sources in batches, after a copy of the
 * database has been made. It can be stopped between batches; what was removed stays removed. Everything it touches is injected.
 */

export type CleanupSource = 'user' | 'background_verification';

/** Faces removed per step; between steps the app gets a turn, so it stays usable. */
export const CLEANUP_BATCH_SIZE = 1000;

export interface CleanupDeps {
    counts: () => { user: number; background: number };
    nextIds: (sources: CleanupSource[], afterId: number, limit: number) => number[];
    remove: (ids: number[]) => { removed: number; refused: number };
    /** A copy of the library database; rejects (for instance when the disk has no room) before anything is removed. */
    backup: () => Promise<string>;
    isRecheckActive: () => boolean;
    yieldToApp: () => Promise<void>;
}

export type CleanupState = 'idle' | 'backing-up' | 'removing' | 'done' | 'stopped' | 'error';

export interface CleanupStatus {
    state: CleanupState;
    /** Faces the run set out to remove. */
    total: number;
    removed: number;
    /** Faces left alone (they belong to a person or are reference faces). */
    refused: number;
    error?: string;
}

const IDLE: CleanupStatus = { state: 'idle', total: 0, removed: 0, refused: 0 };

export class IgnoredFaceCleanupService {
    private current: CleanupStatus = IDLE;
    private running = false;
    private stopRequested = false;

    constructor(private readonly deps: CleanupDeps) {}

    /** How many ignored faces each source holds, for the choice before the run. */
    preview(): { user: number; background: number } {
        return this.deps.counts();
    }

    status(): CleanupStatus {
        return { ...this.current };
    }

    isRunning(): boolean {
        return this.running;
    }

    /** Asks the run to end after the batch in progress. */
    stop(): void {
        this.stopRequested = true;
    }

    async run(sources: CleanupSource[]): Promise<CleanupStatus> {
        if (this.running) return { ...IDLE, state: 'error', error: 'The clean-up is already running' };
        if (sources.length === 0) return this.fail('Choose which ignored faces to remove');
        if (this.deps.isRecheckActive()) return this.fail('The re-check of ignored faces is running; wait until it has finished');

        this.running = true;
        this.stopRequested = false;
        try {
            const counts = this.deps.counts();
            const total = (sources.includes('user') ? counts.user : 0) + (sources.includes('background_verification') ? counts.background : 0);
            this.current = { state: 'backing-up', total, removed: 0, refused: 0 };
            await this.deps.backup();

            this.current = { ...this.current, state: 'removing' };
            let afterId = 0;
            for (;;) {
                const ids = this.deps.nextIds(sources, afterId, CLEANUP_BATCH_SIZE);
                if (ids.length === 0) break;
                const { removed, refused } = this.deps.remove(ids);
                afterId = ids[ids.length - 1];
                this.current = { ...this.current, removed: this.current.removed + removed, refused: this.current.refused + refused };
                await this.deps.yieldToApp();
                if (this.stopRequested) {
                    this.current = { ...this.current, state: 'stopped' };
                    return this.status();
                }
            }
            this.current = { ...this.current, state: 'done' };
            return this.status();
        } catch (error) {
            this.current = { ...this.current, state: 'error', error: error instanceof Error ? error.message : String(error) };
            return this.status();
        } finally {
            this.running = false;
        }
    }

    private fail(error: string): CleanupStatus {
        this.current = { ...IDLE, state: 'error', error };
        return this.status();
    }
}
