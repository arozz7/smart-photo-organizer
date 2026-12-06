/** Lets one heavy read in at a time: after one, the gate stays closed for `minGapMs`, so a request that needs several never blocks long. */
export interface HeavyGate {
    tryEnter(): boolean;
}

export function createHeavyGate(minGapMs: number, now: () => number = Date.now): HeavyGate {
    let lastEntry = Number.NEGATIVE_INFINITY;
    return {
        tryEnter() {
            if (now() - lastEntry < minGapMs) return false;
            lastEntry = now();
            return true;
        },
    };
}

/**
 * Wraps a read that is too slow to run every time the Queues page asks (a count can take a second on a large library, on
 * the thread that serves the window). The value is reused for `maxAgeMs`. A read that fails keeps the last value (null if
 * there was none) and is tried again on the next call. With a `gate`, an old value is only refreshed when the gate lets the
 * read in; otherwise the old value (or null) is returned.
 */
export function cachedValue<T>(read: () => T, maxAgeMs: number, now: () => number = Date.now, gate?: HeavyGate): () => T | null {
    let value: T | null = null;
    let readAt = Number.NEGATIVE_INFINITY;
    return () => {
        if (now() - readAt < maxAgeMs) return value;
        if (gate && !gate.tryEnter()) return value;
        try {
            value = read();
            readAt = now();
        } catch {
            // Keep the last value; the library may be closed for a moment.
        }
        return value;
    };
}
