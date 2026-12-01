/**
 * The waits of a background service's loop, which stopping cuts short: after `cancel()` the current wait ends and later
 * ones return at once, until `reset()`.
 */
export class Sleeper {
    private cancelled = false;
    private readonly waiting = new Set<() => void>();

    sleep(ms: number): Promise<void> {
        if (this.cancelled) return Promise.resolve();
        return new Promise(resolve => {
            const wake = () => {
                clearTimeout(timer);
                this.waiting.delete(wake);
                resolve();
            };
            const timer = setTimeout(wake, ms);
            this.waiting.add(wake);
        });
    }

    cancel(): void {
        this.cancelled = true;
        for (const wake of [...this.waiting]) wake();
    }

    reset(): void {
        this.cancelled = false;
    }
}
