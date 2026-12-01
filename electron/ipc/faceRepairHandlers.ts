import { ipcMain } from 'electron';
import logger from '../logger';
import type { FaceRepairService, FaceRepairStatus } from '../core/services/FaceRepairService';

const NOTHING_TO_REPAIR: FaceRepairStatus = { state: 'off', waiting: 0, skipped: 0, done: 0, secondsLeft: null, error: null };

/** The repair of faces described by the removed second model: its state, and the user's start and pause. */
export function registerFaceRepairHandlers(getService: () => FaceRepairService | null) {
    ipcMain.handle('faceRepair:getStatus', (): FaceRepairStatus => {
        try {
            return getService()?.getStatus() ?? NOTHING_TO_REPAIR;
        } catch (error) {
            // The library is closed while it is being moved or while the app shuts down.
            logger.debug(`[IPC] The repair status could not be read: ${String(error)}`);
            return NOTHING_TO_REPAIR;
        }
    });
    ipcMain.handle('faceRepair:start', async () =>
        (await getService()?.startRepair()) ?? { success: false, error: 'The app is still starting' });
    ipcMain.handle('faceRepair:pause', () => {
        getService()?.pauseRepair();
        return { success: true };
    });
}
