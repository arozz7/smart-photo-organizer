import { ipcMain } from 'electron';
import { z } from 'zod';
import logger from '../logger';
import { getUnscannedScanService } from '../core/services/UnscannedScanDeps';
import type { UnscannedScanService } from '../core/services/UnscannedScanService';

const photoId = z.number().int().positive();
const nothing = z.unknown();
const enabledSchema = z.object({ enabled: z.boolean() }).strict();
const batchSchema = z.object({ queuedIds: z.array(photoId) }).strict();
const amongSchema = z.object({ ids: z.array(photoId) }).strict();

/** Photos that were imported but never scanned: their number, the switch that works through them, and the next batch. */
export function registerUnscannedHandlers() {
    /** Validates the request, then answers with what the service returns. */
    const handle = <T>(channel: string, schema: z.ZodType<T>, answer: (service: UnscannedScanService, request: T) => object | Promise<object>) => {
        ipcMain.handle(channel, async (_event, payload: unknown) => {
            const parsed = schema.safeParse(payload);
            if (!parsed.success) return { success: false, error: 'Invalid request' };
            try {
                return { success: true, ...(await answer(getUnscannedScanService(), parsed.data)) };
            } catch (error) {
                logger.error(`[IPC] ${channel} failed: ${String(error)}`);
                return { success: false, error: String(error) };
            }
        });
    };

    handle('unscanned:getStatus', nothing, service => ({ status: service.getStatus() }));
    handle('unscanned:setEnabled', enabledSchema, (service, request) => {
        service.setEnabled(request.enabled);
        return { status: service.getStatus() };
    });
    handle('unscanned:nextBatch', batchSchema, async (service, request) => ({ photos: await service.nextBatch(request.queuedIds) }));
    handle('unscanned:among', amongSchema, (service, request) => ({ ids: service.neverScannedAmong(request.ids) }));
}
