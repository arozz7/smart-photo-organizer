/** How fast a background job has been going lately, for an estimate of the time left. */

const KEPT = 20;
/** A longer gap between two batches is a break (paused, waiting), not the time a batch takes. */
const BREAK_MS = 60_000;
const MIN_GAPS = 3;

export class RecentPace {
    private batches: { items: number; finishedAt: number }[] = [];

    record(items: number, finishedAt: number): void {
        this.batches = [...this.batches, { items, finishedAt }].slice(-KEPT);
    }

    /** Null until there are enough batches to go by. */
    secondsPerItem(): number | null {
        const steady = this.batches.slice(1)
            .map((batch, index) => ({ items: batch.items, ms: batch.finishedAt - this.batches[index].finishedAt }))
            .filter(gap => gap.ms < BREAK_MS);
        const items = steady.reduce((sum, gap) => sum + gap.items, 0);
        if (steady.length < MIN_GAPS || items === 0) return null;

        return steady.reduce((sum, gap) => sum + gap.ms, 0) / 1000 / items;
    }

    clear(): void {
        this.batches = [];
    }
}
