import { ipcMain } from 'electron';
import { z } from 'zod';
import logger from '../logger';
import { getIgnoredFaceCleanupService } from '../core/services/IgnoredFaceCleanupDeps';

const startSchema = z.object({ sources: z.array(z.enum(['user', 'background_verification'])).min(1).max(2) }).strict();

/** `cleanup:*`: the one-off clean-up of ignored faces (Settings > Database Management). Starting answers at once; the page asks for the status. */
export function registerIgnoredCleanupHandlers() {
    ipcMain.handle('cleanup:preview', async () => {
        try {
            return { success: true, counts: getIgnoredFaceCleanupService().preview() };
        } catch (error) {
            logger.error(`[IPC] cleanup:preview failed: ${String(error)}`);
            return { success: false, error: String(error) };
        }
    });

    ipcMain.handle('cleanup:start', async (_event, payload: unknown) => {
        const parsed = startSchema.safeParse(payload);
        if (!parsed.success) return { success: false, error: 'Invalid request' };
        const service = getIgnoredFaceCleanupService();
        if (service.isRunning()) return { success: false, error: 'The clean-up is already running' };

        const finished = service.run(parsed.data.sources);
        const status = service.status();
        if (status.state === 'error') return { success: false, error: status.error };

        void finished.then(result => logger.info(`[IPC] cleanup finished: ${result.state}, removed ${result.removed}, left ${result.refused}`));
        return { success: true };
    });

    ipcMain.handle('cleanup:stop', async () => {
        getIgnoredFaceCleanupService().stop();
        return { success: true };
    });

    ipcMain.handle('cleanup:status', async () => ({ success: true, status: getIgnoredFaceCleanupService().status() }));
}
