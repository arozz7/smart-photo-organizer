import { ipcMain } from 'electron';
import { z } from 'zod';
import logger from '../logger';
import type { BackgroundWorkService } from '../core/services/backgroundWork/BackgroundWorkService';
import { jobStatusSchema, type JobStatus } from '../core/services/backgroundWork/jobStatus';

const jobListSchema = z.array(jobStatusSchema);

/** What the background jobs are doing. Asked every few seconds while the Queues page is open, so a failure is noted at debug level. */
export function registerBackgroundWorkHandlers(getService: () => BackgroundWorkService | null) {
    ipcMain.handle('background:getWork', async (): Promise<JobStatus[]> => {
        try {
            const jobs = jobListSchema.safeParse(await getService()?.getWork());
            return jobs.success ? jobs.data : [];
        } catch (error) {
            logger.debug(`[IPC] The background work could not be read: ${String(error)}`);
            return [];
        }
    });
}
