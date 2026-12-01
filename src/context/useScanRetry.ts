import { useRef, type Dispatch, type SetStateAction } from 'react';
import { applyRetry, decideRetry, newRetryState, type RetryKind } from '../utils/scanRetry';

/** What the scan queue does around a photo whose analysis was not saved, or was saved late (see utils/scanRetry). */
export function useScanRetry<T extends { id: number }>(
    setQueue: Dispatch<SetStateAction<T[]>>,
    setIsPaused: (paused: boolean) => void,
    setIsProcessing: (processing: boolean) => void,
) {
    const state = useRef(newRetryState());

    return {
        /** The analysis was not saved: the photo stays queued. */
        keepUnfinished(photoId: number, retry: RetryKind, reason: string) {
            const { move, pause } = decideRetry(photoId, retry, state.current);
            console.warn(`[AI] Photo ${photoId} was not saved (${reason}); queue: ${move}${pause ? ', paused' : ''}.`);
            setQueue(queue => applyRetry(queue, photoId, move));
            if (pause) setIsPaused(true);
            setIsProcessing(false);
        },
        /** A result was saved: later timeouts do not follow on from earlier ones. */
        noteAnswered() {
            state.current.timeoutsInARow = 0;
        },
        /** An answer came after its request timed out: the copy moved to the back of the queue needs no second scan. */
        dropLate(photoId: number) {
            setQueue(queue => queue.filter((item, index) => index === 0 || item.id !== photoId));
        },
    };
}
