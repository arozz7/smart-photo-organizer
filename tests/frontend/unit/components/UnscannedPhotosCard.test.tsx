/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { UnscannedPhotosCard } from '../../../../src/components/UnscannedPhotosCard';
import { useUnscannedScan } from '../../../../src/hooks/useUnscannedScan';

const ai = { processingQueue: [] as { id: number }[], addToQueue: vi.fn(), setIsPaused: vi.fn() };
vi.mock('../../../../src/context/AIContext', () => ({ useAI: () => ai }));

const invoke = vi.fn();
const PHOTOS = [{ id: 1, file_path: 'a.jpg' }];
let status: { enabled: boolean; waiting: number; scanned: number; failed: number; missing: number; unreachable: number };

/** The card as the page uses it: fed by the page's one reading of the unscanned photos. */
function Card() {
    return <UnscannedPhotosCard scan={useUnscannedScan()} />;
}

describe('UnscannedPhotosCard', () => {
    beforeEach(() => {
        ai.processingQueue = [];
        ai.addToQueue.mockReset();
        ai.setIsPaused.mockReset();
        status = { enabled: false, waiting: 10829, scanned: 51279, failed: 15, missing: 0, unreachable: 0 };
        invoke.mockReset();
        invoke.mockImplementation(async (channel: string, payload?: { enabled?: boolean }) => {
            if (channel === 'unscanned:nextBatch') return { success: true, photos: PHOTOS };
            if (channel === 'unscanned:setEnabled') status = { ...status, enabled: payload!.enabled! };
            return { success: true, status };
        });
        (window as unknown as { ipcRenderer: unknown }).ipcRenderer = { invoke };
    });

    it('shows how many photos are waiting and how many failed', async () => {
        render(<Card />);

        // the text a screen reader gets; the rolling digits are hidden from it
        expect(await screen.findByText('10,829', { selector: '.sr-only' })).toBeInTheDocument();
        expect(screen.getByText(/15 photos could not be scanned/)).toBeInTheDocument();
    });

    it('switched on with an empty queue, queues the first batch and starts', async () => {
        render(<Card />);

        fireEvent.click(await screen.findByRole('button', { name: 'Scan them all' }));

        await waitFor(() => expect(ai.addToQueue).toHaveBeenCalledWith(PHOTOS, true));
        expect(invoke).toHaveBeenCalledWith('unscanned:setEnabled', { enabled: true });
        expect(await screen.findByRole('button', { name: 'Stop adding photos' })).toBeInTheDocument();
    });

    it('switched on while the queue has work, starts that work and adds nothing yet', async () => {
        ai.processingQueue = [{ id: 5 }];
        render(<Card />);

        fireEvent.click(await screen.findByRole('button', { name: 'Scan them all' }));

        await waitFor(() => expect(ai.setIsPaused).toHaveBeenCalledWith(false));
        expect(ai.addToQueue).not.toHaveBeenCalled();
    });

    it('switched off, only stops adding: the queue is left as it is', async () => {
        status = { ...status, enabled: true };
        render(<Card />);

        fireEvent.click(await screen.findByRole('button', { name: 'Stop adding photos' }));

        await waitFor(() => expect(invoke).toHaveBeenCalledWith('unscanned:setEnabled', { enabled: false }));
        expect(ai.addToQueue).not.toHaveBeenCalled();
        expect(ai.setIsPaused).not.toHaveBeenCalled();
    });

    it('says when files could not be reached, and what to do', async () => {
        status = { ...status, enabled: true, unreachable: 4000 };

        render(<Card />);

        expect(await screen.findByText(/4,000 files could not be reached/)).toBeInTheDocument();
        expect(screen.getByText(/connect the drive/i)).toBeInTheDocument();
    });

    it('offers nothing to do when every photo has been scanned', async () => {
        status = { enabled: false, waiting: 0, scanned: 5, failed: 0, missing: 0, unreachable: 0 };

        render(<Card />);

        expect(await screen.findByText('✓ No photos are waiting to be scanned.')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Scan them all' })).not.toBeInTheDocument();
    });

    it('says why the number could not be read', async () => {
        invoke.mockResolvedValue({ success: false, error: 'db locked' });

        render(<Card />);

        expect(await screen.findByText(/db locked/)).toBeInTheDocument();
    });
});
