/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { QueueRunProvider, useQueueRun } from '../../../../src/context/QueueRunContext';

const ai = { processingQueue: [] as number[] };
let runEnded: () => void;
vi.mock('../../../../src/context/AIContext', () => ({ useAI: () => ai }));
vi.mock('../../../../src/hooks/useUnscannedRefill', () => ({ useUnscannedRefill: (over: () => void) => { runEnded = over; } }));

const queueOf = (length: number) => Array.from({ length }, (_, i) => i);

describe('QueueRunProvider', () => {
    beforeEach(() => { ai.processingQueue = []; });

    const start = () => {
        const hook = renderHook(() => useQueueRun(), { wrapper: QueueRunProvider });
        const queue = (length: number) => { ai.processingQueue = queueOf(length); hook.rerender(); };
        return { hook, queue };
    };

    it('counts the photos that leave the queue one at a time', () => {
        const { hook, queue } = start();

        queue(3);
        queue(2);
        queue(1);

        expect(hook.result.current).toBe(2);
    });

    it('keeps counting through the next batch', () => {
        const { hook, queue } = start();

        queue(1);
        queue(0);
        queue(500);
        queue(499);

        expect(hook.result.current).toBe(2);
    });

    it('starts again when the queue is cleared', () => {
        const { hook, queue } = start();
        queue(5);
        queue(4);

        queue(0);

        expect(hook.result.current).toBe(0);
    });

    it('starts again when there is no more work', () => {
        const { hook, queue } = start();
        queue(1);
        queue(0);

        act(() => runEnded());

        expect(hook.result.current).toBe(0);
    });

    it('does not count photos being added', () => {
        const { hook, queue } = start();

        queue(2);
        queue(9);

        expect(hook.result.current).toBe(0);
    });
});
