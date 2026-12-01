import logger from '../../logger';
import { IService } from '../interfaces/IService';

/** How long the other services get to finish and save their work before the ones they depend on are stopped. */
const FINISH_WORK_MS = 8_000;
/** How long stopping may take altogether; less than the quit deadline, so a stuck service is still named in the log. */
const STOP_ALL_MS = 13_000;

export interface ServiceOptions {
    /** Others depend on this service (the AI engine): it is stopped after them. */
    stopLast?: boolean;
}

export class ServiceManager {
    private static instance: ServiceManager;
    private services: Map<string, IService> = new Map();
    private readonly stopLast = new Set<string>();

    private constructor() { }

    static getInstance(): ServiceManager {
        if (!ServiceManager.instance) {
            ServiceManager.instance = new ServiceManager();
        }
        return ServiceManager.instance;
    }

    register(name: string, service: IService, options: ServiceOptions = {}) {
        this.services.set(name, service);
        if (options.stopLast) this.stopLast.add(name);
        logger.info(`[ServiceManager] Registered service: ${name}`);
    }

    get(name: string): IService | undefined {
        return this.services.get(name);
    }

    async startAll() {
        logger.info('[ServiceManager] Starting all services...');
        for (const [name, service] of this.services) {
            try {
                logger.info(`[ServiceManager] Starting ${name}...`);
                await service.start();
            } catch (error) {
                logger.error(`[ServiceManager] Failed to start ${name}:`, error);
            }
        }
    }

    /**
     * Stops all services: first those that use others, giving them time to finish and save what they are doing, then the
     * rest (ending the engine releases anyone still waiting for it). Returns the names of the services that had not
     * stopped when the time ran out.
     */
    async stopAll(): Promise<string[]> {
        logger.info('[ServiceManager] Stopping all services...');
        const startedAt = Date.now();
        const running = new Set<string>();
        const stop = async (name: string, service: IService) => {
            running.add(name);
            logger.info(`[ServiceManager] Stopping ${name}...`);
            try {
                await service.stop();
            } catch (error) {
                logger.error(`[ServiceManager] Error stopping ${name}:`, error);
            }
            running.delete(name);
            logger.info(`[ServiceManager] Stopped ${name} after ${Date.now() - startedAt} ms.`);
        };
        const stopGroup = (last: boolean) =>
            [...this.services].filter(([name]) => this.stopLast.has(name) === last).map(([name, service]) => stop(name, service));

        const users = stopGroup(false);
        await within(FINISH_WORK_MS, Promise.all(users));
        const providers = stopGroup(true);
        await within(STOP_ALL_MS - (Date.now() - startedAt), Promise.all([...users, ...providers]));

        const stuck = [...running];
        if (stuck.length > 0) logger.error(`[ServiceManager] Did not stop in time: ${stuck.join(', ')}`);
        else logger.info('[ServiceManager] All services stopped.');
        return stuck;
    }
}

/** Waits for `work`, but no longer than `ms`. */
async function within(ms: number, work: Promise<unknown>): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([work, new Promise<void>(resolve => { timer = setTimeout(resolve, Math.max(0, ms)); })]);
    clearTimeout(timer);
}
