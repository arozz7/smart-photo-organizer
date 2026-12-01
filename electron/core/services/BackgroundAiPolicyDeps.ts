import { powerMonitor } from 'electron';
import { AppStateRepository } from '../../data/repositories/AppStateRepository';
import { createBackgroundAiPolicies, type BackgroundAiPolicy, type BackgroundJob } from './BackgroundAiPolicy';

let policies: Record<BackgroundJob, BackgroundAiPolicy> | null = null;

/** The app's one policy for a job: its background service and its Settings card share it. */
export function getBackgroundAiPolicy(job: BackgroundJob): BackgroundAiPolicy {
    if (!policies) {
        policies = createBackgroundAiPolicies({
            readFlag: key => AppStateRepository.getFlag(key),
            writeFlag: (key, value) => AppStateRepository.setFlag(key, value),
            idleSeconds: () => powerMonitor.getSystemIdleTime(),
        });
    }
    return policies[job];
}
