/** A call from the window that takes this long or longer is written to the log. */
export const SLOW_HANDLER_MS = 250;

type Handler = (event: unknown, ...args: unknown[]) => unknown;

interface HandlerHost {
    handle(channel: string, handler: Handler): unknown;
}

interface Clock {
    now(): number;
    report(text: string): void;
}

/**
 * Makes `host.handle` time each handler registered after this call and report the slow ones with their channel name, so a freeze in
 * the log (`[Lag]`) can be matched to the call that caused it. Answers and errors pass through unchanged.
 */
export function timeHandlers(host: HandlerHost, clock: Clock): void {
    const register = host.handle.bind(host);
    host.handle = (channel, handler) => register(channel, async (event, ...args) => {
        const startedAt = clock.now();
        try {
            return await handler(event, ...args);
        } finally {
            const took = clock.now() - startedAt;
            if (took >= SLOW_HANDLER_MS) clock.report(`[Slow] ${channel} took ${took} ms`);
        }
    });
}
