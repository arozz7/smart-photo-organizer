import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockHandle, provider, settings } = vi.hoisted(() => ({
    mockHandle: vi.fn(),
    provider: { sendRequest: vi.fn(), checkStatus: vi.fn() },
    settings: { current: {} as { runtimeUrl?: string } },
}));

vi.mock('electron', () => ({
    // The app version is deliberately one that has no release: the address must not depend on it.
    app: { getPath: () => 'C:\\tmp', getVersion: () => '99.0.0' },
    ipcMain: { handle: mockHandle },
}));
vi.mock('../../../electron/logger', () => ({ default: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
vi.mock('../../../electron/infrastructure/PythonAIProvider', () => ({ pythonProvider: provider }));
vi.mock('../../../electron/core/services/PhotoService', () => ({ PhotoService: {} }));
vi.mock('../../../electron/core/services/ConfigService', () => ({ ConfigService: {} }));
vi.mock('../../../electron/store', () => ({ setAISettings: vi.fn(), getAISettings: () => settings.current }));
vi.mock('../../../electron/db', () => ({ getDB: vi.fn(), getDBLock: vi.fn() }));
vi.mock('../../../electron/data/repositories/FaceRepository', () => ({ FaceRepository: {} }));
vi.mock('../../../electron/core/services/FaceService', () => ({ FaceService: {} }));

import { registerAIHandlers } from '../../../electron/ipc/aiHandlers';

const RUNTIME = 'AI GPU Runtime (Torch/CUDA)';
const RELEASED = 'https://github.com/arozz7/smart-photo-organizer/releases/download/v0.8.1/ai-runtime-win-x64.zip';
const OWN = 'https://example.test/my-runtime.zip';

type Handler = (event: unknown, payload?: unknown) => Promise<unknown>;
const handler = (channel: string) => mockHandle.mock.calls.find(([name]: [string]) => name === channel)![1] as Handler;

/** The address the engine is given to download from, and the one it is asked to show on the model card. */
async function addresses(modelName = RUNTIME) {
    await handler('ai:downloadModel')({}, { modelName });
    await handler('ai:getSystemStatus')({});
    return {
        download: provider.sendRequest.mock.calls[0][1].url as string | undefined,
        shown: provider.checkStatus.mock.calls[0][0].runtimeUrl as string,
    };
}

describe('the AI runtime download address', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        settings.current = {};
        provider.sendRequest.mockResolvedValue({ success: true });
        provider.checkStatus.mockResolvedValue({ status: {} });
        registerAIHandlers();
    });

    it('is the release that holds the runtime, whatever the app version', async () => {
        expect(await addresses()).toEqual({ download: RELEASED, shown: RELEASED });
    });

    it('is the saved address when there is one', async () => {
        settings.current = { runtimeUrl: OWN };

        expect(await addresses()).toEqual({ download: OWN, shown: OWN });
    });

    it('ignores a saved address that is blank', async () => {
        settings.current = { runtimeUrl: '   ' };

        expect(await addresses()).toEqual({ download: RELEASED, shown: RELEASED });
    });

    it('is not sent with other models', async () => {
        expect((await addresses('RealESRGAN_x4plus')).download).toBeUndefined();
    });
});
