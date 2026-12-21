/** The few things the label needs from a window (an Electron BrowserWindow has all of them). */
export interface WindowStateSource {
    isDestroyed(): boolean;
    isMinimized(): boolean;
    isVisible(): boolean;
    isFocused(): boolean;
}

/**
 * A short label for what the user can see of the app, added to the lag log: Windows may slow the timers of an app whose
 * window is minimized, hidden or behind others, and the log must show whether the slow periods match that.
 */
export function windowStateLabel(windows: WindowStateSource[]): string {
    const window = windows.find(candidate => !candidate.isDestroyed());
    if (!window) return 'no window';
    if (window.isMinimized()) return 'window minimized';
    if (!window.isVisible()) return 'window hidden';
    return window.isFocused() ? 'window focused' : 'window in background';
}
