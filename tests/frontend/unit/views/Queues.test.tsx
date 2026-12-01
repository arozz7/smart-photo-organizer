/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import Queues from '../../../../src/views/Queues';
import { NOTHING_TO_GROUP } from '../../../../electron/core/services/groupingStatus';

const ai: Record<string, unknown> = {};
const alerts = { showAlert: vi.fn(), showConfirm: vi.fn() };
vi.mock('../../../../src/context/AIContext', () => ({ useAI: () => ai }));
vi.mock('../../../../src/context/PeopleContext', () => ({ usePeople: () => ({ rebuildIndex: vi.fn() }) }));
vi.mock('../../../../src/context/QueueRunContext', () => ({ useQueueRun: () => 3 }));
vi.mock('../../../../src/context/AlertContext', () => ({ useAlert: () => alerts }));
vi.mock('react-virtuoso', () => ({
    Virtuoso: ({ data, itemContent }: { data: unknown[]; itemContent: (i: number, item: unknown) => React.ReactNode }) =>
        <div>{data.map((item, i) => <div key={i}>{itemContent(i, item)}</div>)}</div>,
}));

const invoke = vi.fn();
const STATUS = {
    insightface: { loaded: true, providers: ['CUDAExecutionProvider'], det_thresh: 0.6 },
    faiss: { loaded: true, count: 12345, dim: 512 },
    vlm: { loaded: false, device: null, model: 'SmolVLM2-2.2B-Instruct' },
    enhancement: { state: 'not_tried', reason: null },
    system: {
        python: '3.12', torch: '2.5.1', cuda_available: true, cuda_device: 'RTX', onnxruntime: '1.20', opencv: '4.10',
        ai_runtime_path: 'X/ai-runtime', ai_runtime_found: true, gpu_memory: null,
    },
};
const HISTORY = [{ id: 2, photo_id: 7, file_path: 'X/holiday.jpg', status: 'success', scan_ms: 1500, tag_ms: 0, timestamp: Date.now() }];

describe('Queues page', () => {
    beforeEach(() => {
        Object.assign(ai, {
            processingQueue: [{ id: 1, file_path: 'X/a.jpg' }, { id: 2, file_path: 'X/b.jpg' }],
            isPaused: true, setIsPaused: vi.fn(), queueConfig: { batchSize: 0, cooldownSeconds: 60 }, setQueueConfig: vi.fn(),
            isCoolingDown: false, cooldownTimeLeft: 0, skipCooldown: vi.fn(), clearQueue: vi.fn(), addToQueue: vi.fn(),
            systemStatus: STATUS, fetchSystemStatus: vi.fn(), scanMetrics: null,
            aiMode: 'GPU', setThrottled: vi.fn(), bucketingStatus: NOTHING_TO_GROUP,
        });
        alerts.showConfirm.mockReset();
        invoke.mockReset();
        invoke.mockImplementation(async (channel: string) => channel === 'db:getMetricsHistory'
            ? { success: true, history: HISTORY, stats: { last_hour_scans: 42 } }
            : channel === 'unscanned:getStatus' || channel === 'unscanned:setEnabled'
                ? { success: true, status: { enabled: false, waiting: 0, scanned: 2, failed: 0, missing: 0, unreachable: 0 } }
                : undefined);
        (window as unknown as { ipcRenderer: unknown }).ipcRenderer = { invoke };
    });

    it('shows the queue: how many are pending, that it is paused, and what is next', async () => {
        render(<Queues />);

        expect(screen.getByText('2 Pending', { selector: '.sr-only' })).toBeInTheDocument();
        expect(screen.getByText('Paused')).toBeInTheDocument();
        expect(screen.getByText('X/a.jpg')).toBeInTheDocument();
        await screen.findAllByText('holiday.jpg');
    });

    it('resumes the queue', async () => {
        render(<Queues />);

        fireEvent.click(screen.getByRole('button', { name: 'Resume' }));

        expect(ai.setIsPaused).toHaveBeenCalledWith(false);
        await screen.findAllByText('holiday.jpg');
    });

    it('clears only after confirming, and stops adding unscanned photos', async () => {
        render(<Queues />);

        fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
        expect(ai.clearQueue).not.toHaveBeenCalled();
        alerts.showConfirm.mock.calls[0][0].onConfirm();

        expect(ai.clearQueue).toHaveBeenCalled();
        await waitFor(() => expect(invoke).toHaveBeenCalledWith('unscanned:setEnabled', { enabled: false }));
    });

    it('saves the batch size', async () => {
        render(<Queues />);

        fireEvent.change(screen.getByPlaceholderText('0 (Unlimited)'), { target: { value: '25' } });

        expect(ai.setQueueConfig).toHaveBeenCalledWith({ batchSize: 25, cooldownSeconds: 60 });
        await screen.findAllByText('holiday.jpg');
    });

    it('shows recent activity read from the library', async () => {
        render(<Queues />);

        expect(await screen.findByText('42')).toBeInTheDocument();
        expect(screen.getAllByText('holiday.jpg').length).toBeGreaterThan(0);
    });

    it('shows how far the queue has got', async () => {
        render(<Queues />);

        expect(screen.getByRole('progressbar', { name: 'Queue progress' })).toHaveAttribute('aria-valuenow', '3');
        await screen.findAllByText('holiday.jpg');
    });

    it('does not slow the scan down while it is open', async () => {
        render(<Queues />);
        await screen.findAllByText('holiday.jpg');

        expect(ai.setThrottled).not.toHaveBeenCalled();
    });

    it('shows the system status', async () => {
        render(<Queues />);

        expect(screen.getByText('12,345')).toBeInTheDocument();
        expect(screen.getByText('Sync FAISS with Database')).toBeInTheDocument();
        await screen.findAllByText('holiday.jpg');
    });
});
