import type { GroupingStatus } from '../groupingStatus';
import type { RunMode, VisibilityStatus } from '../FaceVisibilityService';
import type { RematchStatus } from '../RematchService';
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

/**
 * One of the checks that ask the vision model about faces (face visibility, picture check, visibility of assigned faces). They share
 * one service and report the same status; they already have a mode and a "run now".
 */
export type CheckStatus = Omit<VisibilityStatus, 'remaining'> & { remaining: number | null };

export function visibilitySource(id: string, label: string, getStatus: () => CheckStatus): JobSource {
    return {
        id,
        label,
        read(): JobFacts {
            const status = getStatus();
            return {
                id, label,
                enabled: status.state !== 'off',
                remaining: status.remaining,
                blocker: status.state === 'waiting-busy' ? 'scan' : status.state === 'waiting-away' ? 'away' : null,
                unableReason: status.state === 'error' ? (status.lastError ?? 'The last attempt failed; trying again later') : null,
                lastProblem: status.lastError,
                setAside: null,
                controls: ['mode', 'run-now'],
            };
        },
    };
}

/** Re-matching faces to people: it has work only while a run is in progress. */
export function rematchSource(getStatus: () => Pick<RematchStatus, 'running' | 'autoEnabled' | 'checked' | 'total'>): JobSource {
    const id = 'rematch';
    const label = 'Re-matching faces';
    return {
        id,
        label,
        read(): JobFacts {
            const status = getStatus();
            return {
                id, label, enabled: true,
                remaining: status.running ? Math.max(0, status.total - status.checked) : 0,
                blocker: null, unableReason: null, lastProblem: null, setAside: null, controls: [],
            };
        },
    };
}

export interface BacklogJobDeps {
    id: string;
    label: string;
    /** Items left (a cached count where counting is slow). */
    remaining(): number | null;
    isBusyWithScan(): boolean;
}

/** A job that works through a backlog and has no settings (recording file details of older photos). */
export function backlogSource(deps: BacklogJobDeps): JobSource {
    return {
        id: deps.id,
        label: deps.label,
        read(): JobFacts {
            const remaining = deps.remaining();
            return {
                id: deps.id, label: deps.label, enabled: true, remaining,
                blocker: remaining !== 0 && deps.isBusyWithScan() ? 'scan' : null,
                unableReason: null, lastProblem: null, setAside: null, controls: [],
            };
        },
    };
}

export interface PhotoSearchJobDeps {
    remaining(): number | null;
    problem(): 'no-model' | 'failed' | null;
    isBusyWithScan(): boolean;
}

/** Indexing photos for search by description, which downloading its model switches on. */
export function photoSearchSource(deps: PhotoSearchJobDeps): JobSource {
    const id = 'photo-search';
    const label = 'Photo search index';
    return {
        id,
        label,
        read(): JobFacts {
            const remaining = deps.remaining();
            const problem = deps.problem();
            return {
                // Off until its model is downloaded: a feature nobody has asked for is not a warning.
                id, label, enabled: problem !== 'no-model', remaining,
                blocker: remaining !== 0 && deps.isBusyWithScan() ? 'scan' : null,
                unableReason: null,
                lastProblem: problem === 'failed' ? 'The last attempt failed; trying again shortly' : null,
                setAside: null,
                controls: [],
            };
        },
    };
}

export interface PeriodicJobDeps {
    id: string;
    label: string;
    /** A pass is in progress or waiting to run. */
    isWorking(): boolean;
    /** What the last pass left behind (a failure that will be retried), or null. */
    problem(): string | null;
    isBusyWithScan(): boolean;
}

/** A job that runs a pass now and then (duplicate check, search index sync, suggestion propagation): no count, only whether a pass is due. */
export function periodicSource(deps: PeriodicJobDeps): JobSource {
    return {
        id: deps.id,
        label: deps.label,
        read(): JobFacts {
            const working = deps.isWorking();
            return {
                id: deps.id, label: deps.label, enabled: true,
                remaining: working ? null : 0,
                blocker: working && deps.isBusyWithScan() ? 'scan' : null,
                unableReason: null, lastProblem: deps.problem(), setAside: null, controls: [],
            };
        },
    };
}
