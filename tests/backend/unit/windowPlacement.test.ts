import { describe, it, expect } from 'vitest';
import { planWindow, MIN_WINDOW, DEFAULT_SIZE, type Rect } from '../../../electron/windows/windowPlacement';

const screen1080: Rect = { x: 0, y: 0, width: 1920, height: 1040 }; // work area (the taskbar is not part of it)
const rightHand: Rect = { x: 1920, y: 0, width: 2560, height: 1400 };
const laptop: Rect = { x: 0, y: 0, width: 1280, height: 640 };

describe('planWindow', () => {
    it('opens at the default size, centred by the system, when nothing was saved', () => {
        const plan = planWindow(undefined, [screen1080], screen1080);

        expect(plan).toEqual({ width: DEFAULT_SIZE.width, height: DEFAULT_SIZE.height, x: undefined, y: undefined, maximized: false, minWidth: MIN_WINDOW.width, minHeight: MIN_WINDOW.height });
    });

    it('keeps a saved size and position that are on a screen', () => {
        const plan = planWindow({ x: 100, y: 80, width: 1400, height: 900 }, [screen1080], screen1080);

        expect(plan).toMatchObject({ x: 100, y: 80, width: 1400, height: 900 });
    });

    it('keeps a window that was saved on a second screen when that screen is still there', () => {
        const plan = planWindow({ x: 2100, y: 100, width: 1500, height: 1000 }, [screen1080, rightHand], screen1080);

        expect(plan).toMatchObject({ x: 2100, y: 100, width: 1500, height: 1000 });
    });

    it('puts a window back on the main screen, centred, when its screen is gone', () => {
        const plan = planWindow({ x: 2100, y: 100, width: 1500, height: 1000 }, [screen1080], screen1080);

        expect(plan).toMatchObject({ width: 1500, height: 1000, x: 210, y: 20 });
    });

    it('treats a window with only a sliver on a screen as off screen', () => {
        const plan = planWindow({ x: 1900, y: 100, width: 1200, height: 800 }, [screen1080], screen1080);

        expect(plan.x).toBe(360);
    });

    it('moves a window that hangs over an edge so it fits on its screen', () => {
        const plan = planWindow({ x: 1000, y: 600, width: 1200, height: 800 }, [screen1080], screen1080);

        expect(plan).toMatchObject({ x: 720, y: 240, width: 1200, height: 800 });
    });

    it('raises a saved size below the minimum window', () => {
        const plan = planWindow({ x: 0, y: 0, width: 640, height: 480 }, [screen1080], screen1080);

        expect(plan).toMatchObject({ width: MIN_WINDOW.width, height: MIN_WINDOW.height });
    });

    it('never opens larger than the screen, and lowers the minimum to what the screen can show', () => {
        const plan = planWindow({ x: 0, y: 0, width: 1500, height: 900 }, [laptop], laptop);

        expect(plan).toMatchObject({ width: 1280, height: 640, minWidth: 1100, minHeight: 640 });
    });

    it('carries the maximised state, with the normal size and position still checked', () => {
        const plan = planWindow({ x: 5000, y: 0, width: 1300, height: 850, maximized: true }, [screen1080], screen1080);

        expect(plan.maximized).toBe(true);
        expect(plan).toMatchObject({ width: 1300, height: 850, x: 310, y: 95 });
    });

    it('ignores a saved size that is not a number', () => {
        const plan = planWindow({ x: 10, y: 10, width: Number.NaN, height: 0 }, [screen1080], screen1080);

        expect(plan).toMatchObject({ width: DEFAULT_SIZE.width, height: DEFAULT_SIZE.height });
    });
});
