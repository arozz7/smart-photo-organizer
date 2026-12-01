import logger from '../logger';

/** The app is closed after this long, whatever is still running. Services get less (see ServiceManager.stopAll). */
export const QUIT_DEADLINE_MS = 15_000;

export interface QuitDeps {
    requestShutdown(): void;
    /** Stops all services and returns the names of those that did not stop in time. */
    stopServices(): Promise<string[]>;
    recordCleanShutdown(): void;
    quit(): void;
    /** Ends the engine and the app at once. */
    forceExit(): void;
}

/**
 * The `before-quit` handler: holds the quit while the services finish and save their work, and forces it after the
 * deadline, so a service that cannot stop never leaves the app running without a window.
 */
export function createQuitHandler(deps: QuitDeps): (event: { preventDefault(): void }) => void {
    let state: 'running' | 'stopping' | 'stopped' = 'running';

    const shutDown = async () => {
        // Left running after quit() on purpose: it also covers a quit that hangs.
        setTimeout(() => {
            logger.error(`[Main] Shutdown did not finish within ${QUIT_DEADLINE_MS} ms; forcing the exit.`);
            deps.forceExit();
        }, QUIT_DEADLINE_MS);
        try {
            deps.requestShutdown();
            const stuck = await deps.stopServices();
            if (stuck.length === 0) deps.recordCleanShutdown();
        } catch (error) {
            logger.error('[Main] Error stopping services:', error);
        }
        state = 'stopped';
        logger.info('[Main] Shutdown complete.');
        deps.quit();
    };

    return event => {
        if (state === 'stopped') return;
        event.preventDefault();
        if (state === 'stopping') return;
        state = 'stopping';
        logger.info('[Main] Graceful shutdown started...');
        void shutDown();
    };
}
