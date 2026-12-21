/**
 * @vitest-environment happy-dom
 */
import { renderHook, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AppearanceProvider, useAppearance } from '../../../../src/context/AppearanceContext';

const invoke = vi.fn();
let systemIsDark = true;
const listeners = new Set<() => void>();

function wrapper({ children }: { children: ReactNode }) {
    return <AppearanceProvider>{children}</AppearanceProvider>;
}

describe('AppearanceContext', () => {
    beforeEach(() => {
        invoke.mockReset().mockImplementation(async (channel: string, payload?: { appearance: string }) =>
            channel === 'appearance:get' ? { success: true, appearance: 'sand' } : { success: true, appearance: payload?.appearance });
        (window as unknown as { ipcRenderer: unknown }).ipcRenderer = { invoke };
        systemIsDark = true;
        listeners.clear();
        window.matchMedia = ((query: string) => ({
            media: query,
            get matches() { return systemIsDark; },
            addEventListener: (_: string, listener: () => void) => listeners.add(listener),
            removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
        })) as unknown as typeof window.matchMedia;
        document.documentElement.removeAttribute('data-theme');
    });

    it('shows the saved choice on the page root', async () => {
        const { result } = renderHook(() => useAppearance(), { wrapper });
        await act(async () => { await Promise.resolve(); });

        expect(result.current.appearance).toBe('sand');
        expect(document.documentElement.dataset.theme).toBe('sand');
    });

    it('saves a new choice and applies it', async () => {
        const { result } = renderHook(() => useAppearance(), { wrapper });
        await act(async () => { await Promise.resolve(); });

        await act(async () => { await result.current.setAppearance('graphite'); });

        expect(invoke).toHaveBeenCalledWith('appearance:set', { appearance: 'graphite' });
        expect(document.documentElement.dataset.theme).toBe('graphite');
    });

    it('follows the system when asked to, also when the system changes', async () => {
        const { result } = renderHook(() => useAppearance(), { wrapper });
        await act(async () => { await Promise.resolve(); });
        await act(async () => { await result.current.setAppearance('system'); });
        expect(document.documentElement.dataset.theme).toBe('graphite');

        systemIsDark = false;
        act(() => listeners.forEach(listener => listener()));

        expect(document.documentElement.dataset.theme).toBe('sand');
    });

    it('keeps the current look when saving fails', async () => {
        const { result } = renderHook(() => useAppearance(), { wrapper });
        await act(async () => { await Promise.resolve(); });
        invoke.mockResolvedValueOnce({ success: false, error: 'no' });

        await act(async () => { await result.current.setAppearance('graphite'); });

        expect(result.current.appearance).toBe('sand');
        expect(document.documentElement.dataset.theme).toBe('sand');
    });
});
