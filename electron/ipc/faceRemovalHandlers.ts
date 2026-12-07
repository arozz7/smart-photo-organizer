import { ipcMain } from 'electron';
import { z } from 'zod';
import logger from '../logger';
import { FaceRemovalRepository } from '../data/repositories/FaceRemovalRepository';

/** Most faces one request may remove (the clean-up sends batches). */
export const MAX_REMOVE_IDS = 5000;

export const removeFacesSchema = z.object({ ids: z.array(z.number().int().positive()).min(1).max(MAX_REMOVE_IDS) }).strict();

/** `faces:remove`: removes faces that are not faces (see `FaceRemovalRepository`). Irreversible; refuses faces of a person and reference faces. */
export function registerFaceRemovalHandlers() {
    ipcMain.handle('faces:remove', async (_event, payload: unknown) => {
        const parsed = removeFacesSchema.safeParse(payload);
        if (!parsed.success) return { success: false, error: 'Invalid request' };
        try {
            const { removed, refused } = FaceRemovalRepository.remove(parsed.data.ids);
            logger.info(`[IPC] faces:remove removed ${removed}, refused ${refused}`);
            return { success: true, removed, refused };
        } catch (error) {
            logger.error(`[IPC] faces:remove failed: ${String(error)}`);
            return { success: false, error: String(error) };
        }
    });
}
