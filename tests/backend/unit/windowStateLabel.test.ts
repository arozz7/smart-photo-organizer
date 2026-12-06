import { describe, it, expect } from 'vitest';
import { windowStateLabel, type WindowStateSource } from '../../../electron/utils/windowStateLabel';

const window = (state: Partial<{ destroyed: boolean; minimized: boolean; visible: boolean; focused: boolean }>): WindowStateSource => ({
    isDestroyed: () => state.destroyed ?? false,
    isMinimized: () => state.minimized ?? false,
    isVisible: () => state.visible ?? true,
    isFocused: () => state.focused ?? false,
});

describe('windowStateLabel', () => {
    it('says there is no window when none is open or all are closed', () => {
        expect(windowStateLabel([])).toBe('no window');
        expect(windowStateLabel([window({ destroyed: true })])).toBe('no window');
    });

    it('names what the user can see: focused, in the background, minimized or hidden', () => {
        expect(windowStateLabel([window({ focused: true })])).toBe('window focused');
        expect(windowStateLabel([window({ focused: false })])).toBe('window in background');
        expect(windowStateLabel([window({ minimized: true })])).toBe('window minimized');
        expect(windowStateLabel([window({ visible: false })])).toBe('window hidden');
    });

    it('reports a minimized window as minimized even though it is not visible', () => {
        expect(windowStateLabel([window({ minimized: true, visible: false })])).toBe('window minimized');
    });

    it('uses the first open window', () => {
        expect(windowStateLabel([window({ destroyed: true }), window({ focused: true })])).toBe('window focused');
    });
});
