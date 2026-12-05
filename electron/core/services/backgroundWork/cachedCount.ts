/**
 * Wraps a count that is too slow to run every time the Queues page asks (a few hundred milliseconds on a large library,
 * on the thread that serves the window). The number is reused for `maxAgeMs`. A count that fails keeps the last number
 * (null if there was none) and is tried again on the next call.
 */
export function cachedCount(count: () => number, maxAgeMs: number, now: () => number = Date.now): () => number | null {
    let value: number | null = null;
    let countedAt = Number.NEGATIVE_INFINITY;
    return () => {
        if (now() - countedAt < maxAgeMs) return value;
        try {
            value = count();
            countedAt = now();
        } catch {
            // Keep the last number; the library may be closed for a moment.
        }
        return value;
    };
}
