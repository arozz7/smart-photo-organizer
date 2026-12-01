import { ipcMain } from 'electron';
import { z } from 'zod';
import logger from '../logger';
import { getBackgroundAiPolicy } from '../core/services/BackgroundAiPolicyDeps';
import { BACKGROUND_JOBS, type BackgroundAiPolicy } from '../core/services/BackgroundAiPolicy';
import { setAwayMinutesSchema, setModeSchema } from './faceVisibilityHandlers';

const job = z.enum(BACKGROUND_JOBS);
const getSchema = z.object({ job }).strict();
const modeSchema = setModeSchema.extend({ job });
const awaySchema = setAwayMinutesSchema.extend({ job });

/** The Settings cards that say when captions, and the face verification, may use the GPU (`backgroundai:*`). */
export function registerBackgroundAiHandlers() {
    /** Validates the request, applies the change to the job's policy and answers with the job's settings. */
    const handle = <T extends { job: z.infer<typeof job> }>(
        channel: string,
        schema: z.ZodType<T>,
        change: (policy: BackgroundAiPolicy, request: T) => void,
    ) => {
        ipcMain.handle(channel, async (_event, payload: unknown) => {
            const parsed = schema.safeParse(payload);
            if (!parsed.success) return { success: false, error: 'Invalid request' };
            try {
                const policy = getBackgroundAiPolicy(parsed.data.job);
                change(policy, parsed.data);
                return { success: true, settings: policy.getSettings() };
            } catch (error) {
                logger.error(`[IPC] ${channel} failed: ${String(error)}`);
                return { success: false, error: String(error) };
            }
        });
    };

    handle('backgroundai:getSettings', getSchema, () => undefined);
    handle('backgroundai:setMode', modeSchema, (policy, request) => { policy.setMode(request.mode); });
    handle('backgroundai:setAwayMinutes', awaySchema, (policy, request) => { policy.setAwayMinutes(request.minutes); });
}
