/**
 * @vitest-environment happy-dom
 */
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

const { hook } = vi.hoisted(() => ({ hook: { current: {} as Record<string, unknown> } }));
vi.mock('../../../../src/hooks/useIgnoredFaceCleanup', () => ({ useIgnoredFaceCleanup: () => hook.current }));

import { IgnoredFacesCleanupCard } from '../../../../src/components/IgnoredFacesCleanupCard';

const setup = (extra: Record<string, unknown> = {}) => {
    hook.current = {
        counts: { user: 28976, background: 18908 }, chosen: { user: true, background: true }, chosenTotal: 47884, toggle: vi.fn(),
        status: { state: 'idle', total: 0, removed: 0, refused: 0 }, running: false, error: null, start: vi.fn(), stop: vi.fn(), ...extra,
    };
    render(<IgnoredFacesCleanupCard />);
    return hook.current as { toggle: ReturnType<typeof vi.fn>; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> };
};

describe('IgnoredFacesCleanupCard', () => {
    it('shows how many ignored faces each source holds, each with a tick box', () => {
        const ctrl = setup();

        expect(screen.getByLabelText(/Ignored by you/)).toBeChecked();
        expect(screen.getByText(/28,976/)).toBeInTheDocument();
        expect(screen.getByText(/18,908/)).toBeInTheDocument();
        fireEvent.click(screen.getByLabelText(/Ignored by the background check/));
        expect(ctrl.toggle).toHaveBeenCalledWith('background');
    });

    it('asks first, naming the number of faces, the backup and that it cannot be undone, and starts only when confirmed', async () => {
        const ctrl = setup();

        fireEvent.click(screen.getByRole('button', { name: 'Remove ignored faces' }));
        expect(ctrl.start).not.toHaveBeenCalled();
        expect(screen.getByText(/Remove 47,884 ignored faces\?/)).toBeInTheDocument();
        expect(within(screen.getByRole('dialog')).getByText(/copy of your library/)).toBeInTheDocument();
        expect(within(screen.getByRole('dialog')).getByText(/cannot be undone/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Remove' }));

        await waitFor(() => expect(ctrl.start).toHaveBeenCalledTimes(1));
    });

    it('cannot start with nothing ticked', () => {
        setup({ chosen: { user: false, background: false }, chosenTotal: 0 });

        expect(screen.getByRole('button', { name: 'Remove ignored faces' })).toBeDisabled();
    });

    it('shows the progress and a Stop button while it runs, and no Start', () => {
        const ctrl = setup({ running: true, status: { state: 'removing', total: 47884, removed: 12000, refused: 0 } });

        expect(screen.getByText(/12,000 of 47,884/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Remove ignored faces' })).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
        expect(ctrl.stop).toHaveBeenCalled();
    });

    it('says a copy of the library is being made first', () => {
        setup({ running: true, status: { state: 'backing-up', total: 47884, removed: 0, refused: 0 } });

        expect(screen.getByText(/Making a copy of your library/)).toBeInTheDocument();
    });

    it('reports the result of a finished or stopped run, and why a run could not start', () => {
        setup({ status: { state: 'stopped', total: 47884, removed: 3000, refused: 2 }, error: 'The re-check of ignored faces is running' });

        expect(screen.getByText(/Stopped: removed 3,000/)).toBeInTheDocument();
        expect(screen.getByText(/2 faces were kept/)).toBeInTheDocument();
        expect(screen.getByText(/The re-check of ignored faces is running/)).toBeInTheDocument();
    });
});
