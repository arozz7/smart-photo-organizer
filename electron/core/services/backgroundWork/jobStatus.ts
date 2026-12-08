import { z } from 'zod';

/** What a job is doing, as the Queues page words it. */
export const JOB_STATES = ['running', 'waiting-for-scan', 'waiting-until-away', 'cannot-run', 'off', 'nothing-to-do'] as const;
export type JobState = (typeof JOB_STATES)[number];

/** What holds a job back for now: a scan or re-check has priority, or the job waits until the user is away. */
export type JobBlocker = 'scan' | 'recheck' | 'away';

/** Controls a job already has (the page shows only these; there are no new ones). */
export const JOB_CONTROLS = ['mode', 'run-now', 'pause'] as const;
export type JobControl = (typeof JOB_CONTROLS)[number];

/** What a job's adapter reports; cheap to read, no state of its own. */
export interface JobFacts {
    id: string;
    label: string;
    /** False when the user turned the job off. */
    enabled: boolean;
    /** Items left, or null where counting would not be cheap. */
    remaining: number | null;
    blocker: JobBlocker | null;
    /** Why the engine cannot do the work (for example a model is missing); null when it can. */
    unableReason: string | null;
    lastProblem: string | null;
    /** Items set aside after repeated failures, or null when the job has no such list. */
    setAside: number | null;
    controls: JobControl[];
}

export const jobStatusSchema = z.object({
    id: z.string().min(1),
    label: z.string().min(1),
    state: z.enum(JOB_STATES),
    /** Why, when the state needs words (cannot-run). */
    detail: z.string().nullable(),
    remaining: z.number().int().nonnegative().nullable(),
    lastProblem: z.string().nullable(),
    setAside: z.number().int().nonnegative().nullable(),
    controls: z.array(z.enum(JOB_CONTROLS)),
});
export type JobStatus = z.infer<typeof jobStatusSchema>;

function stateOf(facts: JobFacts): JobState {
    if (!facts.enabled) return 'off';
    if (facts.unableReason) return 'cannot-run';
    if (facts.remaining === 0) return 'nothing-to-do';
    if (facts.blocker === 'scan' || facts.blocker === 'recheck') return 'waiting-for-scan';
    if (facts.blocker === 'away') return 'waiting-until-away';
    return 'running';
}

export function describeJob(facts: JobFacts): JobStatus {
    const state = stateOf(facts);
    return {
        id: facts.id,
        label: facts.label,
        state,
        detail: state === 'cannot-run' ? facts.unableReason : null,
        remaining: facts.remaining,
        lastProblem: facts.lastProblem,
        setAside: facts.setAside,
        controls: facts.controls,
    };
}
