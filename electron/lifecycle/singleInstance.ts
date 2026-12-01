import logger from '../logger';

export interface SingleInstanceApp {
    requestSingleInstanceLock(): boolean;
    exit(code: number): void;
    on(event: 'second-instance', listener: () => void): unknown;
}

export interface RunningWindow {
    isDestroyed(): boolean;
    isMinimized(): boolean;
    restore(): void;
    show(): void;
    focus(): void;
}

/**
 * Allows one running copy per user-data folder: two would work on the same library at once. A second launch exits at
 * once and the running copy is shown instead. Returns false in that second launch.
 */
export function claimSingleInstance(app: SingleInstanceApp, showRunning: () => void): boolean {
    if (!app.requestSingleInstanceLock()) {
        logger.info('[Main] The app is already running; showing that window instead.');
        app.exit(0);
        return false;
    }
    app.on('second-instance', () => showRunning());
    return true;
}

/** Brings the window to the front, or opens one if the app has finished starting and has none left. */
export function showRunningWindow(window: RunningWindow | null, started: boolean, createWindow: () => void): void {
    if (!window || window.isDestroyed()) {
        if (started) createWindow();
        return;
    }
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
}
