/**
 * What happens to the scan queue when a photo's analysis was not saved. The photo is never dropped just because the
 * engine did not answer.
 *
 *  - 'pause':  the app is closing or the engine cannot work: the photo stays first and the queue pauses.
 *  - 'later':  it timed out: it goes to the back; the queue pauses after several timeouts in a row.
 *  - 'failed': the answer could not be saved: it goes to the back, and after a few tries it is set aside (the reason is
 *              in the scan history).
 */
export type RetryKind = 'pause' | 'later' | 'failed';
export type QueueMove = 'stay' | 'toBack' | 'remove';

const TIMEOUTS_BEFORE_PAUSE = 3;
const SAVE_ATTEMPTS = 3;

export interface RetryState {
    timeoutsInARow: number;
    saveFailures: Map<number, number>;
}

export const newRetryState = (): RetryState => ({ timeoutsInARow: 0, saveFailures: new Map() });

/** Decides what to do with the photo, and updates `state`. */
export function decideRetry(photoId: number, retry: RetryKind, state: RetryState): { move: QueueMove; pause: boolean } {
    if (retry === 'pause') return { move: 'stay', pause: true };

    if (retry === 'later') {
        state.timeoutsInARow++;
        const pause = state.timeoutsInARow >= TIMEOUTS_BEFORE_PAUSE;
        if (pause) state.timeoutsInARow = 0;
        return { move: 'toBack', pause };
    }

    const failures = (state.saveFailures.get(photoId) ?? 0) + 1;
    state.saveFailures.set(photoId, failures);
    if (failures < SAVE_ATTEMPTS) return { move: 'toBack', pause: false };
    state.saveFailures.delete(photoId);
    return { move: 'remove', pause: false };
}

/** The queue after that decision. It changes only while the photo is still first in line. */
export function applyRetry<T extends { id: number }>(queue: T[], photoId: number, move: QueueMove): T[] {
    if (queue[0]?.id !== photoId || move === 'stay') return queue;
    const [head, ...rest] = queue;
    return move === 'toBack' ? [...rest, head] : rest;
}
