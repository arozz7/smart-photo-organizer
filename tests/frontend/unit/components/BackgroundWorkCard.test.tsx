/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BackgroundWorkCard } from '../../../../src/components/queues/BackgroundWorkCard';

const ai: Record<string, unknown> = {};
vi.mock('../../../../src/context/AIContext', () => ({ useAI: () => ai }));
vi.mock('../../../../src/components/queues/FaceRepairRow', () => ({ FaceRepairRow: () => null }));

const running = {
    state: 'running', active: true, offset: 4700, total: 23030, remaining: 18330,
    waitingFor: null, retryAt: null, secondsLeft: 900,
};
const show = (changes: object = {}) => {
    ai.bucketingStatus = { ...running, ...changes };
    render(<BackgroundWorkCard />);
};

describe('Background work card', () => {
    beforeEach(() => { delete ai.bucketingStatus; });

    it('shows how far face grouping has got and about how long it still takes', () => {
        show();

        expect(screen.getByText('Face grouping')).toBeInTheDocument();
        expect(screen.getByText('Running')).toBeInTheDocument();
        expect(screen.getByText('4,700 grouped, 18,330 left')).toBeInTheDocument();
        expect(screen.getByText('About 15 min left')).toBeInTheDocument();
        const bar = screen.getByRole('progressbar', { name: 'Face grouping progress' });
        expect([bar.getAttribute('aria-valuenow'), bar.getAttribute('aria-valuemax')]).toEqual(['4700', '23030']);
    });

    it('says the time left will follow while the pace is unknown', () => {
        show({ secondsLeft: null });

        expect(screen.getByText('Time left is shown shortly')).toBeInTheDocument();
    });

    it('words the last minute plainly', () => {
        show({ secondsLeft: 20 });

        expect(screen.getByText('Less than a minute left')).toBeInTheDocument();
    });

    it.each([
        ['scan', 'Waiting for the scan'],
        ['recheck', 'Waiting for the face re-check'],
    ])('says what it waits for (%s), keeping the progress in view', (waitingFor, words) => {
        show({ state: 'waiting', active: false, waitingFor, secondsLeft: null });

        expect(screen.getByText(words)).toBeInTheDocument();
        expect(screen.getByRole('progressbar')).toBeInTheDocument();
        expect(screen.queryByText(/left is shown|min left/)).toBeNull();
    });

    it('says when it tries again after a failure', () => {
        const retryAt = new Date(2030, 0, 1, 20, 45).getTime();
        show({ state: 'retrying', active: false, retryAt, secondsLeft: null });

        const time = new Date(retryAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        expect(screen.getByText(`Trying again at ${time}`)).toBeInTheDocument();
    });

    it('shows no progress bar when there is nothing to group', () => {
        show({ state: 'idle', active: false, offset: 0, total: 0, remaining: 0, secondsLeft: null });

        expect(screen.getByText('Nothing to group')).toBeInTheDocument();
        expect(screen.queryByRole('progressbar')).toBeNull();
    });
});
