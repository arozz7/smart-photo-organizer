/**
 * Where and how large the main window opens. A pure function of what was saved and the screens that are there now, so it can be
 * tested without Electron. The rules (DESIGN.md, sizing): a minimum window of 1100 x 700 that is never larger than the screen,
 * a saved position that must be on a visible screen, and the maximised state remembered.
 */
export interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}

/** What is stored about the window: the normal (not maximised) size and position, and whether it was maximised. */
export interface SavedWindow {
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    maximized?: boolean;
}

export interface WindowPlan {
    width: number;
    height: number;
    /** Undefined lets the system place the window. */
    x: number | undefined;
    y: number | undefined;
    maximized: boolean;
    minWidth: number;
    minHeight: number;
}

export const MIN_WINDOW = { width: 1100, height: 700 };
export const DEFAULT_SIZE = { width: 1200, height: 800 };
/** At least this much of the window must be on a screen for the saved position to count; otherwise the window is brought back. */
const MIN_VISIBLE = { width: 100, height: 50 };

const isSize = (value: number | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const isCoordinate = (value: number | undefined): value is number => typeof value === 'number' && Number.isFinite(value);

function overlap(a: Rect, b: Rect): { width: number; height: number } {
    return {
        width: Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x),
        height: Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y),
    };
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high));

export function planWindow(saved: SavedWindow | undefined, workAreas: Rect[], primary: Rect): WindowPlan {
    const wantedWidth = isSize(saved?.width) ? saved.width : DEFAULT_SIZE.width;
    const wantedHeight = isSize(saved?.height) ? saved.height : DEFAULT_SIZE.height;
    const hasPosition = isCoordinate(saved?.x) && isCoordinate(saved?.y);
    const maximized = saved?.maximized === true;

    // The screen the saved window mostly sits on (or the main screen when there is no saved position or it is off every screen).
    let target = primary;
    let onScreen = false;
    if (hasPosition) {
        const savedRect = { x: saved.x as number, y: saved.y as number, width: wantedWidth, height: wantedHeight };
        let best = 0;
        for (const area of workAreas) {
            const shared = overlap(savedRect, area);
            const visible = shared.width >= Math.min(MIN_VISIBLE.width, wantedWidth) && shared.height >= Math.min(MIN_VISIBLE.height, wantedHeight);
            if (visible && shared.width * shared.height > best) {
                best = shared.width * shared.height;
                target = area;
                onScreen = true;
            }
        }
    }

    const minWidth = Math.min(MIN_WINDOW.width, target.width);
    const minHeight = Math.min(MIN_WINDOW.height, target.height);
    const width = clamp(wantedWidth, minWidth, target.width);
    const height = clamp(wantedHeight, minHeight, target.height);

    if (!hasPosition) return { width, height, x: undefined, y: undefined, maximized, minWidth, minHeight };

    const x = onScreen ? clamp(saved.x as number, target.x, target.x + target.width - width) : target.x + Math.round((target.width - width) / 2);
    const y = onScreen ? clamp(saved.y as number, target.y, target.y + target.height - height) : target.y + Math.round((target.height - height) / 2);
    return { width, height, x, y, maximized, minWidth, minHeight };
}
