/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useUnscannedRefill } from '../../../../src/hooks/useUnscannedRefill';

const ai = { processingQueue: [] as unknown[], addToQueue: vi.fn() };
vi.mock('../../../../src/context/AIContext', () => ({ useAI: () => ai }));

const invoke = vi.fn();
const PHOTOS = [{ id: 1, file_path: 'a.jpg' }];
let saved: unknown[];
let batch: unknown[];
const batchRequests = () => invoke.mock.calls.filter(([channel]) => channel === 'unscanned:nextBatch');
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

describe('useUnscannedRefill', () => {
    beforeEach(() => {
        ai.processingQueue = [];
        ai.addToQueue.mockReset();
        saved = [];
        batch = PHOTOS;
        invoke.mockReset();
        invoke.mockImplementation(async (channel: string) =>
            channel === 'settings:getAIQueue' ? saved : { success: true, photos: batch });
        (window as unknown as { ipcRenderer: unknown }).ipcRenderer = { invoke };
    });

    it('fills an empty queue, without starting or resuming it', async () => {
        renderHook(() => useUnscannedRefill(() => undefined));

        await waitFor(() => expect(ai.addToQueue).toHaveBeenCalledWith(PHOTOS));
        expect(ai.addToQueue.mock.calls[0]).toHaveLength(1); // no "start now"
    });

    it('waits for the saved queue to be loaded before filling', async () => {
        saved = [{ id: 9 }]; // the app has not put it into the queue yet

        renderHook(() => useUnscannedRefill(() => undefined));
        await settle();

        expect(batchRequests()).toEqual([]);
    });

    it('tops the queue up when it runs empty', async () => {
        saved = [{ id: 9 }];
        ai.processingQueue = [{ id: 9 }];
        const { rerender } = renderHook(() => useUnscannedRefill(() => undefined));
        await settle();
        expect(batchRequests()).toEqual([]);

        ai.processingQueue = [];
        rerender();

        await waitFor(() => expect(ai.addToQueue).toHaveBeenCalledWith(PHOTOS));
    });

    it('adds nothing when there is nothing to add, and says the work is over', async () => {
        batch = [];
        const over = vi.fn();

        renderHook(() => useUnscannedRefill(over));

        await waitFor(() => expect(over).toHaveBeenCalledTimes(1));
        expect(ai.addToQueue).not.toHaveBeenCalled();
    });

    it('does not say the work is over while there is more to add', async () => {
        const over = vi.fn();

        renderHook(() => useUnscannedRefill(over));
        await waitFor(() => expect(ai.addToQueue).toHaveBeenCalled());

        expect(over).not.toHaveBeenCalled();
    });
});
