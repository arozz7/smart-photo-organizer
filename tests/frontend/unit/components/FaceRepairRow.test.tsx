/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FaceRepairRow } from '../../../../src/components/queues/FaceRepairRow';

const repair = { status: null as unknown, busy: false, start: vi.fn(), pause: vi.fn() };
vi.mock('../../../../src/hooks/useFaceRepair', () => ({ useFaceRepair: () => repair }));

const show = (status: object) => {
    repair.status = { state: 'off', waiting: 28476, skipped: 0, done: 0, secondsLeft: null, error: null, ...status };
    return render(<FaceRepairRow />);
};

describe('Blurry face repair row', () => {
    beforeEach(() => { repair.status = null; repair.busy = false; repair.start.mockClear(); repair.pause.mockClear(); });

    it('shows nothing when there is nothing to repair', () => {
        const { container } = show({ waiting: 0 });

        expect(container).toBeEmptyDOMElement();
    });

    it('shows nothing before the state is known', () => {
        const { container } = render(<FaceRepairRow />);

        expect(container).toBeEmptyDOMElement();
    });

    it('explains the repair and starts it when asked', () => {
        show({});

        expect(screen.getByText(/28,476 faces were described by a model the app no longer uses/)).toBeInTheDocument();
        expect(screen.getByText(/backed up first/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Start repair' }));
        expect(repair.start).toHaveBeenCalled();
    });

    it('cannot be started twice while the backup is being made', () => {
        repair.busy = true;
        show({});

        expect(screen.getByRole('button', { name: 'Backing up…' })).toBeDisabled();
    });

    it('shows progress and time left while it runs, with a way to pause', () => {
        show({ state: 'running', waiting: 20000, done: 8000, secondsLeft: 3600 });

        expect(screen.getByText('Running')).toBeInTheDocument();
        expect(screen.getByText('8,000 done, 20,000 left')).toBeInTheDocument();
        expect(screen.getByText('About 1 h left')).toBeInTheDocument();
        const bar = screen.getByRole('progressbar', { name: 'Blurry face repair progress' });
        expect([bar.getAttribute('aria-valuenow'), bar.getAttribute('aria-valuemax')]).toEqual(['8000', '28000']);
        fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
        expect(repair.pause).toHaveBeenCalled();
    });

    it.each([['waiting', 'Waiting for the scan'], ['retrying', 'Trying again soon']])('says when it is %s', (state, words) => {
        show({ state, done: 2 });

        expect(screen.getByText(words)).toBeInTheDocument();
    });

    it('says how many faces could not be read and offers them again', () => {
        show({ waiting: 0, skipped: 12 });

        expect(screen.getByText(/12 faces could not be read/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(repair.start).toHaveBeenCalled();
    });

    it('says why it stopped or could not start', () => {
        show({ error: 'Could not start: Not enough free disk space' });

        expect(screen.getByRole('alert')).toHaveTextContent('Could not start: Not enough free disk space');
    });
});
