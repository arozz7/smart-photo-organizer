import { ipcMain } from 'electron';
import { z } from 'zod';
import logger from '../logger';
import { FaceRemovalRepository } from '../data/repositories/FaceRemovalRepository';
import { FaceRepository } from '../data/repositories/FaceRepository';
import { getRemovedFaceRestoreService } from '../core/services/RemovedFaceRestoreDeps';

/** Most faces one restore may take (each photo is scanned again). */
export const MAX_RESTORE_IDS = 200;

const listSchema = z.object({
    source: z.enum(['all', 'user', 'background_verification']),
    offset: z.number().int().min(0),
    limit: z.number().int().min(1).max(500),
}).strict();

const ignoredListSchema = z.object({
    page: z.number().int().min(1).default(1),
    limit: z.number().int().min(1).max(500).default(50),
    order: z.enum(['asc', 'desc']).default('asc'),
    source: z.enum(['all', 'user', 'background_verification']).default('all'),
}).strict();

const restoreSchema = z.object({ ids: z.array(z.number().int().positive()).min(1).max(MAX_RESTORE_IDS) }).strict();

/** The Set aside lists (Edge Cases): `db:getIgnoredFaces` (the Ignored list), `removed:*` (the Removed list and Restore). */
export function registerRemovedFaceHandlers() {
    ipcMain.handle('db:getIgnoredFaces', async (_event, payload: unknown) => {
        const parsed = ignoredListSchema.safeParse(payload ?? {});
        if (!parsed.success) return { success: false, error: 'Invalid request' };
        try {
            const { page, limit, order, source } = parsed.data;
            return { success: true, ...FaceRepository.getIgnoredFaces(page, limit, order, source) };
        } catch (error) {
            logger.error(`[IPC] db:getIgnoredFaces failed: ${String(error)}`);
            return { success: false, error: String(error) };
        }
    });

    ipcMain.handle('removed:list', async (_event, payload: unknown) => {
        const parsed = listSchema.safeParse(payload);
        if (!parsed.success) return { success: false, error: 'Invalid request' };
        try {
            const { source, offset, limit } = parsed.data;
            return { success: true, faces: FaceRemovalRepository.listRemoved(source, offset, limit), counts: FaceRemovalRepository.countRemoved() };
        } catch (error) {
            logger.error(`[IPC] removed:list failed: ${String(error)}`);
            return { success: false, error: String(error) };
        }
    });

    ipcMain.handle('removed:restore', async (_event, payload: unknown) => {
        const parsed = restoreSchema.safeParse(payload);
        if (!parsed.success) return { success: false, error: 'Invalid request' };
        try {
            const { restored, photos } = await getRemovedFaceRestoreService().restore(parsed.data.ids);
            logger.info(`[IPC] removed:restore restored ${restored} faces in ${photos} photos`);
            return { success: true, restored, photos };
        } catch (error) {
            logger.error(`[IPC] removed:restore failed: ${String(error)}`);
            return { success: false, error: String(error) };
        }
    });
}
