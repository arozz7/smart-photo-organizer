import { ipcMain } from 'electron';
import { z } from 'zod';
import logger from '../logger';
import { getJunkGroupService } from '../core/services/JunkGroupDeps';

const listSchema = z.object({ minShare: z.number().min(0).max(1).optional() }).strict();

/** `junk:list`: the Review Needed groups that are mostly not faces (Edge Cases > Check > Whole groups). Read only; Remove and Ignore use the face handlers. */
export function registerJunkGroupHandlers() {
    ipcMain.handle('junk:list', async (_event, payload: unknown) => {
        const parsed = listSchema.safeParse(payload ?? {});
        if (!parsed.success) return { success: false, error: 'Invalid request' };
        try {
            return { success: true, ...getJunkGroupService().list(parsed.data.minShare) };
        } catch (error) {
            logger.error(`[IPC] junk:list failed: ${String(error)}`);
            return { success: false, error: String(error) };
        }
    });
}
