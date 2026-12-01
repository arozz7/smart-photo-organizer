/** What face grouping is doing, as the status bar and the Queues page show it. */
export type GroupingState = 'idle' | 'running' | 'waiting' | 'retrying';

/** What has priority over grouping at the moment. */
export type GroupingBlocker = 'scan' | 'recheck';

export interface GroupingStatus {
    state: GroupingState;
    /** True while faces are being grouped. */
    active: boolean;
    /** Faces grouped in this run. */
    offset: number;
    /** Faces grouped in this run and faces still waiting, so it grows when faces arrive during a run. */
    total: number;
    remaining: number;
    waitingFor: GroupingBlocker | null;
    /** When a failed attempt is repeated (milliseconds since 1970). */
    retryAt: number | null;
    /** Null while the pace is not known, or while nothing is running. */
    secondsLeft: number | null;
}

export interface GroupingFacts {
    done: number;
    remaining: number;
    waitingFor: GroupingBlocker | null;
    /** The time before which a failed attempt is not repeated; 0 when there was none. */
    retryAt: number;
    secondsPerFace: number | null;
    now: number;
}

export const NOTHING_TO_GROUP: GroupingStatus = {
    state: 'idle', active: false, offset: 0, total: 0, remaining: 0, waitingFor: null, retryAt: null, secondsLeft: null,
};

export function describeGrouping({ done, remaining, waitingFor, retryAt, secondsPerFace, now }: GroupingFacts): GroupingStatus {
    if (remaining <= 0) return NOTHING_TO_GROUP;

    const state: GroupingState = waitingFor ? 'waiting' : retryAt > now ? 'retrying' : 'running';
    return {
        state,
        active: state === 'running',
        offset: done,
        total: done + remaining,
        remaining,
        waitingFor,
        retryAt: state === 'retrying' ? retryAt : null,
        secondsLeft: state === 'running' && secondsPerFace !== null ? Math.round(remaining * secondsPerFace) : null,
    };
}
