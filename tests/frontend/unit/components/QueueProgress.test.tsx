/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueueProgress } from '../../../../src/components/queues/QueueProgress';

const ai = { processingQueue: [] as number[], queueConfig: { batchSize: 0, cooldownSeconds: 60 }, isPaused: false };
let done: number;
vi.mock('../../../../src/context/AIContext', () => ({ useAI: () => ai }));
vi.mock('../../../../src/context/QueueRunContext', () => ({ useQueueRun: () => done }));

const bar = () => screen.getByRole('progressbar', { name: 'Queue progress' });

describe('QueueProgress', () => {
    beforeEach(() => {
        ai.processingQueue = Array.from({ length: 300 }, (_, i) => i);
        ai.isPaused = false;
        done = 100;
    });

    it('shows how many are processed and left, and about how long that takes', () => {
        render(<QueueProgress adding={false} waiting={0} perPhoto={2} />);

        expect(bar()).toHaveAttribute('aria-valuenow', '100');
        expect(bar()).toHaveAttribute('aria-valuemax', '400');
        expect(screen.getByText('100 processed, 300 left')).toBeInTheDocument();
        expect(screen.getByText('About 10 min left')).toBeInTheDocument();
        expect((bar().firstElementChild as HTMLElement).style.transform).toBe('scaleX(0.25)');
    });

    it('counts the photos still waiting while they are being added to the queue', () => {
        render(<QueueProgress adding waiting={900} perPhoto={2} />);

        expect(screen.getByText('100 processed, 900 left')).toBeInTheDocument();
        expect(bar()).toHaveAttribute('aria-valuemax', '1000');
    });

    it('says the time is for once the queue is resumed', () => {
        ai.isPaused = true;

        render(<QueueProgress adding={false} waiting={0} perPhoto={2} />);

        expect(screen.getByText('About 10 min once resumed')).toBeInTheDocument();
    });

    it('says when the time will be known', () => {
        render(<QueueProgress adding={false} waiting={0} perPhoto={null} />);

        expect(screen.getByText('Time left is shown after a few photos')).toBeInTheDocument();
    });

    it('is not shown when there is nothing to do', () => {
        ai.processingQueue = [];

        render(<QueueProgress adding={false} waiting={50} perPhoto={2} />);

        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    });
});
