/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { AIProvider, useAI } from '../../../../src/context/AIContext';

vi.mock('../../../../src/context/AlertContext', () => ({ useAlert: () => ({ showAlert: vi.fn() }) }));
vi.mock('../../../../src/context/ToastContext', () => ({ useToast: () => ({ addToast: vi.fn() }) }));

const invoke = vi.fn();
const listeners = new Map<string, (payload: unknown) => void>();
const calls = (channel: string) => invoke.mock.calls.filter(([name]) => name === channel);
const result = (photoId: number, total: number) =>
    act(async () => { listeners.get('ai:scan-result')!({ type: 'analysis_result', photoId, metrics: { load: 1, scan: 2, tag: 0, total } }); });

describe('AIProvider scan timing', () => {
    beforeEach(() => {
        listeners.clear();
        invoke.mockReset();
        invoke.mockImplementation(async (channel: string) => channel === 'settings:getAIQueue' ? [] : undefined);
        (window as unknown as { ipcRenderer: unknown }).ipcRenderer = {
            invoke,
            on: (channel: string, listener: (payload: unknown) => void) => { listeners.set(channel, listener); return () => undefined; },
        };
    });

    it('keeps the last scan’s times and the fastest of this session', async () => {
        const { result: hook } = renderHook(() => useAI(), { wrapper: AIProvider });

        await result(1, 900);
        await result(2, 1500);

        expect(hook.current.scanMetrics).toMatchObject({ total: 1500, best: 900 });
    });

    it('does not read the library’s statistics after a scan: only the page that shows them does', async () => {
        renderHook(() => useAI(), { wrapper: AIProvider });

        await result(1, 900);

        expect(calls('db:getMetricsHistory')).toEqual([]);
    });

    it('loads the saved queue once', async () => {
        renderHook(() => useAI(), { wrapper: AIProvider });

        await waitFor(() => expect(calls('settings:getAIQueue').length).toBeGreaterThan(0));

        expect(calls('settings:getAIQueue')).toHaveLength(1);
    });
});
