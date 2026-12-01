/**
 * @vitest-environment happy-dom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SystemStatusCard } from '../../../../src/components/queues/SystemStatusCard';
import type { SystemStatus } from '../../../../src/types/systemStatus';

const ai: { aiMode: string; systemStatus: SystemStatus | null; fetchSystemStatus: () => void } =
    { aiMode: 'GPU', systemStatus: null, fetchSystemStatus: vi.fn() };
const rebuildIndex = vi.fn();
const showAlert = vi.fn();
vi.mock('../../../../src/context/AIContext', () => ({ useAI: () => ai }));
vi.mock('../../../../src/context/PeopleContext', () => ({ usePeople: () => ({ rebuildIndex }) }));
vi.mock('../../../../src/context/AlertContext', () => ({ useAlert: () => ({ showAlert }) }));

const GIB = 1024 ** 3;
const status = (): SystemStatus => ({
    insightface: { loaded: true, providers: ['CUDAExecutionProvider'], det_thresh: 0.6 },
    faiss: { loaded: true, count: 12345, dim: 512 },
    vlm: { loaded: true, device: 'cuda', model: 'SmolVLM2-2.2B-Instruct' },
    enhancement: { state: 'not_tried', reason: null },
    system: {
        python: '3.12', torch: '2.5.1', cuda_available: true, cuda_device: 'Test GPU', onnxruntime: '1.20', opencv: '4.10',
        ai_runtime_path: 'X/ai-runtime', ai_runtime_found: true, gpu_memory: { used_bytes: 2 * GIB, total_bytes: 8 * GIB },
    },
});
const invoke = vi.fn();
let settings: { vlmEnabled: boolean; captionTiming: string };
let captionMode: string;
/** The value shown beside a label. */
const row = (label: string) => screen.getByText(label).parentElement!;

describe('SystemStatusCard', () => {
    beforeEach(() => {
        ai.aiMode = 'GPU';
        ai.systemStatus = status();
        rebuildIndex.mockReset().mockResolvedValue({ success: true, count: 7 });
        showAlert.mockReset();
        settings = { vlmEnabled: true, captionTiming: 'background' };
        captionMode = 'away';
        invoke.mockReset();
        invoke.mockImplementation(async (channel: string) => {
            if (channel === 'app:getVersion') return '9.8.7';
            if (channel === 'ai:getSettings') return settings;
            if (channel === 'backgroundai:getSettings') return { success: true, settings: { mode: captionMode, awayMinutes: 5 } };
            return undefined;
        });
        (window as unknown as { ipcRenderer: unknown }).ipcRenderer = { invoke };
    });

    it('shows the engine mode, where faces are detected and the vision model runs, memory and versions', async () => {
        render(<SystemStatusCard />);

        expect(screen.getByText('Graphics card: Test GPU')).toBeInTheDocument();
        expect(row('Face detection')).toHaveTextContent('Graphics card');
        expect(row('Vision model')).toHaveTextContent('Loaded on the graphics card');
        expect(row('Photo enhancement')).toHaveTextContent('Not used since the engine started');
        expect(row('AI runtime')).toHaveTextContent('Found');
        // the card reports what every program is using, not only this one
        expect(row('Graphics memory')).toHaveTextContent('2.0 of 8.0 GB in use (all apps)');
        await waitFor(() => expect(row('App')).toHaveTextContent('v9.8.7'));
        expect(row('Photo descriptions')).toHaveTextContent('When you are away');
    });

    it('warns when face detection is on the processor although a graphics card is available', () => {
        ai.systemStatus!.insightface.providers = ['CPUExecutionProvider'];

        render(<SystemStatusCard />);

        expect(row('Face detection')).toHaveTextContent('! Processor, although a graphics card is available');
    });

    it('says what is not loaded yet, and why enhancement could not load', () => {
        ai.systemStatus!.insightface.loaded = false;
        ai.systemStatus!.vlm = { loaded: false, device: null, model: 'SmolVLM2-2.2B-Instruct' };
        ai.systemStatus!.enhancement = { state: 'unavailable', reason: 'No module named basicsr' };
        ai.systemStatus!.system.gpu_memory = null;

        render(<SystemStatusCard />);

        expect(row('Face detection')).toHaveTextContent('Not loaded yet');
        expect(row('Vision model')).toHaveTextContent('Not loaded (loads when needed)');
        expect(row('Photo enhancement')).toHaveTextContent('✗ Could not load');
        expect(screen.getByText('No module named basicsr')).toBeInTheDocument();
        expect(row('Graphics memory')).toHaveTextContent('Shown once the graphics card is in use');
    });

    it.each([
        [{ vlmEnabled: false, captionTiming: 'scan' }, 'away', 'Off'],
        [{ vlmEnabled: true, captionTiming: 'scan' }, 'off', 'With each scan'],
        [{ vlmEnabled: true, captionTiming: 'background' }, 'off', 'Off'],
        [{ vlmEnabled: true, captionTiming: 'background' }, 'always', 'In the background'],
    ])('says when photos are described (%o, background %s)', async (chosen, mode, text) => {
        settings = chosen;
        captionMode = mode;

        render(<SystemStatusCard />);

        await waitFor(() => expect(row('Photo descriptions')).toHaveTextContent(text));
    });

    it('rebuilds the search index and says how it went', async () => {
        render(<SystemStatusCard />);

        fireEvent.click(screen.getByRole('button', { name: 'Sync FAISS with Database' }));

        await waitFor(() => expect(showAlert).toHaveBeenCalledWith(expect.objectContaining({ title: 'Index Synced' })));
        expect(ai.fetchSystemStatus).toHaveBeenCalled();
    });

    it('says it is still reading the status', () => {
        ai.systemStatus = null;
        ai.aiMode = 'UNKNOWN';

        render(<SystemStatusCard />);

        expect(screen.getByText('Loading status...')).toBeInTheDocument();
    });
});
