/** Failures in a row before an item is set aside. */
export const FAILURES_BEFORE_SET_ASIDE = 3;

/**
 * Counts, for this session only, how often an item could not be processed, so one that never works stops holding back
 * the others. Nothing is stored: the item is offered again after the next start of the app.
 */
export class FailureCounter {
    private readonly failures = new Map<number, number>();

    /** Records one failure; returns true when the item has now been set aside. */
    record(id: number): boolean {
        const count = (this.failures.get(id) ?? 0) + 1;
        this.failures.set(id, count);
        return count >= FAILURES_BEFORE_SET_ASIDE;
    }

    /** Sets an item aside at once. */
    setAside(id: number): void {
        this.failures.set(id, FAILURES_BEFORE_SET_ASIDE);
    }

    isSetAside(id: number): boolean {
        return (this.failures.get(id) ?? 0) >= FAILURES_BEFORE_SET_ASIDE;
    }

    get setAsideIds(): number[] {
        return [...this.failures.keys()].filter(id => this.isSetAside(id));
    }

    get setAsideCount(): number {
        return this.setAsideIds.length;
    }
}
