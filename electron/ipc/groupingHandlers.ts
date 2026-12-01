import { ipcMain } from 'electron';
import logger from '../logger';
import type { BackgroundBucketingService } from '../core/services/BackgroundBucketingService';
import { NOTHING_TO_GROUP, type GroupingStatus } from '../core/services/groupingStatus';

/** How far face grouping has got. Asked every second while it runs, so a failure is only noted at debug level. */
export function registerGroupingHandlers(getService: () => BackgroundBucketingService | null) {
    ipcMain.handle('db:getBucketingStatus', (): GroupingStatus => {
        try {
            return getService()?.getStatus() ?? NOTHING_TO_GROUP;
        } catch (error) {
            // The library is closed while it is being moved or while the app shuts down.
            logger.debug(`[IPC] The grouping status could not be read: ${String(error)}`);
            return NOTHING_TO_GROUP;
        }
    });
}
