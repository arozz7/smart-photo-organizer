import type { GroupingStatus } from '../groupingStatus';
import type { RunMode } from '../FaceVisibilityService';
import type { JobFacts } from './jobStatus';
import type { JobSource } from './BackgroundWorkService';

/** Face grouping: its own service already knows what is left and what it waits for. */
export function groupingSource(getStatus: () => GroupingStatus): JobSource {
    const id = 'grouping';
    const label = 'Face grouping';
    return {
        id,
        label,
        read(): JobFacts {
            const status = getStatus();
            return {
                id, label, enabled: true,
                remaining: status.remaining,
                blocker: status.waitingFor,
                unableReason: null,
                lastProblem: status.state === 'retrying' ? 'The last attempt failed; trying again shortly' : null,
                setAside: null,
                controls: [],
            };
        },
    };
}

export interface PolicyJobDeps {
    id: string;
    label: string;
    /** The user's choice of when the job may use the GPU. */
    mode(): RunMode;
    /** The job waits until the user is away (the "away" mode, user still at the computer). */
    isHeldForAway(): boolean;
    isBusyWithScan(): boolean;
    /** Items left, or null where counting is not cheap. */
    remaining(): number | null;
    /** The feature's own switch (for example Smart Tags); false means the job is off whatever the mode. */
    featureOn(): boolean;
}

/** A job with its own "when may it use the GPU" choice (photo descriptions, the face check). */
export function policyJobSource(deps: PolicyJobDeps): JobSource {
    return {
        id: deps.id,
        label: deps.label,
        read(): JobFacts {
            const blocker = deps.isBusyWithScan() ? 'scan' : deps.isHeldForAway() ? 'away' : null;
            return {
                id: deps.id, label: deps.label,
                enabled: deps.featureOn() && deps.mode() !== 'off',
                remaining: deps.remaining(),
                blocker,
                unableReason: null,
                lastProblem: null,
                setAside: null,
                controls: ['mode'],
            };
        },
    };
}
