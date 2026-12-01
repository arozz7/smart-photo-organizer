/**
 * @vitest-environment happy-dom
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ModelDownloader from '../../../../src/components/ModelDownloader';

const { promptUser } = vi.hoisted(() => ({ promptUser: vi.fn() }));
vi.mock('../../../../src/context/AlertContext', () => ({ useAlert: () => ({ promptUser }) }));

const BUILT_IN = 'https://example.test/built-in.zip';
const invoke = vi.fn();

/** Opens the dialog with the given saved settings and presses "Edit Link"; returns what the prompt was given. */
async function editLink(saved: { runtimeUrl?: string }) {
    invoke.mockImplementation(async (channel: string) => {
        if (channel === 'ai:getSettings') return saved;
        if (channel === 'ai:getSystemStatus') {
            return { models: { 'AI GPU Runtime (Torch/CUDA)': { exists: false, url: saved.runtimeUrl ?? BUILT_IN, size: 1 } } };
        }
        return undefined;
    });
    render(<ModelDownloader open onOpenChange={() => { }} />);
    fireEvent.click(await screen.findByText('Edit Link'));
    await waitFor(() => expect(promptUser).toHaveBeenCalled());
    return promptUser.mock.calls[0][0] as { defaultValue: string; onConfirm: (value?: string) => Promise<void> };
}

const savedSettings = () => invoke.mock.calls.find(([channel]) => channel === 'ai:saveSettings')![1];

describe('ModelDownloader: editing the AI runtime address', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.ipcRenderer = { invoke, on: () => () => { } } as unknown as typeof window.ipcRenderer;
    });

    it('starts empty when no own address is saved, so saving does not freeze the built-in one', async () => {
        const prompt = await editLink({});

        expect(prompt.defaultValue).toBe('');
        await prompt.onConfirm(prompt.defaultValue);
        expect(savedSettings().runtimeUrl).toBeUndefined();
    });

    it('starts with the saved address and clears it when emptied', async () => {
        const prompt = await editLink({ runtimeUrl: 'https://example.test/own.zip' });

        expect(prompt.defaultValue).toBe('https://example.test/own.zip');
        await prompt.onConfirm('  ');
        expect(savedSettings().runtimeUrl).toBeUndefined();
    });
});
