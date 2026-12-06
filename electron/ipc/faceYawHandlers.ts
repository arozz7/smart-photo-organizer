import { ipcMain } from 'electron';
import { z } from 'zod';
import logger from '../logger';
import { FaceRepository } from '../data/repositories/FaceRepository';

/** Most faces one request may ask about (a page of groups). */
export const MAX_YAW_IDS = 20000;

export const getYawsSchema = z.object({ ids: z.array(z.number().int().positive()).max(MAX_YAW_IDS) }).strict();

/** `faces:getYaws`: the head angle of the faces asked for, so the Pose buttons can narrow the groups in Review Needed. Read only. */
export function registerFaceYawHandlers() {
    ipcMain.handle('faces:getYaws', async (_event, payload: unknown) => {
        const parsed = getYawsSchema.safeParse(payload);
        if (!parsed.success) return { success: false, error: 'Invalid request' };
        try {
            return { success: true, yaws: Object.fromEntries(FaceRepository.getYawsByIds(parsed.data.ids)) };
        } catch (error) {
            logger.error(`[IPC] faces:getYaws failed: ${String(error)}`);
            return { success: false, error: String(error) };
        }
    });
}
