import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockHandle, policy, other } = vi.hoisted(() => ({
    mockHandle: vi.fn(),
    policy: { getSettings: vi.fn(), setMode: vi.fn(), setAwayMinutes: vi.fn() },
    other: { getSettings: vi.fn(), setMode: vi.fn(), setAwayMinutes: vi.fn() },
}));

vi.mock('electron', () => ({ ipcMain: { handle: mockHandle } }));
vi.mock('../../../electron/logger', () => ({ default: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
vi.mock('../../../electron/core/services/FaceVisibilityDeps', () => ({ getFaceVisibilityService: vi.fn() }));
vi.mock('../../../electron/core/services/BackgroundAiPolicyDeps', () => ({ getBackgroundAiPolicy: (job: string) => (job === 'faceCheck' ? policy : other) }));

import { registerBackgroundAiHandlers } from '../../../electron/ipc/backgroundAiHandlers';

type Handler = (event: unknown, payload?: unknown) => Promise<{ success: boolean; error?: string } & Record<string, unknown>>;
const handler = (channel: string) => mockHandle.mock.calls.find(([name]: [string]) => name === channel)![1] as Handler;
const SETTINGS = { mode: 'away', awayMinutes: 5 };

describe('backgroundAiHandlers', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        policy.getSettings.mockReturnValue(SETTINGS);
        registerBackgroundAiHandlers();
    });

    it('returns the settings', async () => {
        expect(await handler('backgroundai:getSettings')({}, { job: 'faceCheck' })).toEqual({ success: true, settings: SETTINGS });
    });

    it('saves a valid run mode and away time', async () => {
        await handler('backgroundai:setMode')({}, { job: 'faceCheck', mode: 'off' });
        await handler('backgroundai:setAwayMinutes')({}, { job: 'faceCheck', minutes: 10 });

        expect(policy.setMode).toHaveBeenCalledWith('off');
        expect(policy.setAwayMinutes).toHaveBeenCalledWith(10);
        expect(other.setMode).not.toHaveBeenCalled();
    });

    it('refuses invalid values without calling the policy', async () => {
        for (const payload of [{ job: 'faceCheck', mode: 'sometimes' }, { mode: 'off' }, { job: 'gardening', mode: 'off' }, null]) {
            expect((await handler('backgroundai:setMode')({}, payload)).success).toBe(false);
        }
        for (const payload of [{ job: 'faceCheck', minutes: 0 }, { job: 'faceCheck', minutes: 2.5 }, { minutes: 5 }, null]) {
            expect((await handler('backgroundai:setAwayMinutes')({}, payload)).success).toBe(false);
        }
        expect(policy.setMode).not.toHaveBeenCalled();
        expect(policy.setAwayMinutes).not.toHaveBeenCalled();
    });

    it('turns a thrown error into a failure', async () => {
        policy.getSettings.mockImplementation(() => { throw new Error('db locked'); });

        const result = await handler('backgroundai:getSettings')({}, { job: 'faceCheck' });

        expect(result.success).toBe(false);
        expect(result.error).toContain('db locked');
    });
});
