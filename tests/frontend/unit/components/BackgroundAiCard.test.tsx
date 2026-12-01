/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BackgroundAiCard } from '../../../../src/components/BackgroundAiCard';

const invoke = vi.fn();
let settings = { mode: 'away', awayMinutes: 5 };

describe('BackgroundAiCard', () => {
    beforeEach(() => {
        settings = { mode: 'away', awayMinutes: 5 };
        invoke.mockReset();
        invoke.mockImplementation(async (channel: string, payload?: { mode?: string; minutes?: number }) => {
            if (channel === 'backgroundai:setMode') settings = { ...settings, mode: payload!.mode! };
            if (channel === 'backgroundai:setAwayMinutes') settings = { ...settings, awayMinutes: payload!.minutes! };
            return { success: true, settings };
        });
        (window as unknown as { ipcRenderer: unknown }).ipcRenderer = { invoke };
    });

    it('shows the saved choice', async () => {
        render(<BackgroundAiCard job="faceCheck" />);

        await waitFor(() => expect(screen.getByLabelText('When to run')).toBeEnabled());
        expect(screen.getByLabelText('When to run')).toHaveValue('away');
        expect(screen.getByLabelText('Minutes away')).toHaveValue('5');
    });

    it('saves a new run mode and hides the away time when it does not apply', async () => {
        render(<BackgroundAiCard job="faceCheck" />);
        await waitFor(() => expect(screen.getByLabelText('When to run')).toBeEnabled());

        fireEvent.change(screen.getByLabelText('When to run'), { target: { value: 'off' } });

        await waitFor(() => expect(screen.queryByLabelText('Minutes away')).not.toBeInTheDocument());
        expect(invoke).toHaveBeenCalledWith('backgroundai:setMode', { job: 'faceCheck', mode: 'off' });
    });

    it('saves a new away time', async () => {
        render(<BackgroundAiCard job="faceCheck" />);
        await waitFor(() => expect(screen.getByLabelText('When to run')).toBeEnabled());

        fireEvent.change(screen.getByLabelText('Minutes away'), { target: { value: '15' } });

        await waitFor(() => expect(invoke).toHaveBeenCalledWith('backgroundai:setAwayMinutes', { job: 'faceCheck', minutes: 15 }));
    });

    it("reads and shows each job's own setting", async () => {
        render(<BackgroundAiCard job="captions" />);

        expect(screen.getByText('Captions and Smart Tags')).toBeInTheDocument();
        await waitFor(() => expect(invoke).toHaveBeenCalledWith('backgroundai:getSettings', { job: 'captions' }));
    });

    it('says that the face check only suggests', async () => {
        render(<BackgroundAiCard job="faceCheck" />);

        expect(screen.getByText(/nothing is ignored by it/i)).toBeInTheDocument();
        await waitFor(() => expect(screen.getByLabelText('When to run')).toBeEnabled());
    });

    it('says why the settings could not be read', async () => {
        invoke.mockResolvedValue({ success: false, error: 'db locked' });

        render(<BackgroundAiCard job="faceCheck" />);

        expect(await screen.findByText(/db locked/)).toBeInTheDocument();
    });
});
