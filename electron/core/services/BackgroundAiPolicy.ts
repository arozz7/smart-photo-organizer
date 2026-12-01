import { DEFAULT_AWAY_MINUTES, DEFAULT_MODE, MAX_AWAY_MINUTES, MIN_AWAY_MINUTES, RUN_MODES, type RunMode } from './FaceVisibilityService';

/** The background jobs that each have their own "when may it use the GPU" choice. */
export const BACKGROUND_JOBS = ['captions', 'faceCheck'] as const;
export type BackgroundJob = (typeof BACKGROUND_JOBS)[number];

export interface BackgroundAiKeys {
    mode: string;
    awayMinutes: string;
}

/** The caption choice keeps the names of the single choice both jobs once shared. */
const KEYS: Record<BackgroundJob, BackgroundAiKeys> = {
    captions: { mode: 'background_ai_mode', awayMinutes: 'background_ai_away_minutes' },
    faceCheck: { mode: 'face_check_mode', awayMinutes: 'face_check_away_minutes' },
};

export interface BackgroundAiPolicyDeps {
    readFlag(key: string): string | null;
    writeFlag(key: string, value: string): void;
    /** Seconds since the last keyboard or mouse input. */
    idleSeconds(): number;
}

export interface BackgroundAiSettings {
    mode: RunMode;
    awayMinutes: number;
}

/** What a background service needs to know before it uses the GPU. */
export interface BackgroundAiHold {
    isHeld(): boolean;
}

/**
 * When may one background job (photo captions, or the face verification) use the GPU: never, only while the user is away
 * (the default, like the face checks), or whenever no scan or AI work is running.
 */
export class BackgroundAiPolicy implements BackgroundAiHold {
    constructor(
        private readonly deps: BackgroundAiPolicyDeps,
        private readonly keys: BackgroundAiKeys = KEYS.captions,
    ) {}

    getSettings(): BackgroundAiSettings {
        const mode = this.deps.readFlag(this.keys.mode);
        const minutes = Number(this.deps.readFlag(this.keys.awayMinutes));
        return {
            mode: RUN_MODES.find(known => known === mode) ?? DEFAULT_MODE,
            awayMinutes: isAwayMinutes(minutes) ? minutes : DEFAULT_AWAY_MINUTES,
        };
    }

    /** Returns false (and changes nothing) for a mode that does not exist. */
    setMode(mode: string): boolean {
        if (!(RUN_MODES as readonly string[]).includes(mode)) return false;
        this.deps.writeFlag(this.keys.mode, mode);
        return true;
    }

    /** Returns false (and changes nothing) for a value that is not a whole number of minutes from 1 to 60. */
    setAwayMinutes(minutes: number): boolean {
        if (!isAwayMinutes(minutes)) return false;
        this.deps.writeFlag(this.keys.awayMinutes, String(minutes));
        return true;
    }

    isHeld(): boolean {
        const { mode, awayMinutes } = this.getSettings();
        if (mode === 'off') return true;
        return mode === 'away' && this.deps.idleSeconds() < awayMinutes * 60;
    }
}

/**
 * One policy per job. The first time, the face check starts from the choice the two jobs shared, and saves it as its own,
 * so a later change to captions cannot switch the face check on.
 */
export function createBackgroundAiPolicies(deps: BackgroundAiPolicyDeps): Record<BackgroundJob, BackgroundAiPolicy> {
    const captions = new BackgroundAiPolicy(deps, KEYS.captions);
    const faceCheck = new BackgroundAiPolicy(deps, KEYS.faceCheck);
    const shared = captions.getSettings();
    if (deps.readFlag(KEYS.faceCheck.mode) === null) faceCheck.setMode(shared.mode);
    if (deps.readFlag(KEYS.faceCheck.awayMinutes) === null) faceCheck.setAwayMinutes(shared.awayMinutes);
    return { captions, faceCheck };
}

function isAwayMinutes(value: number): boolean {
    return Number.isInteger(value) && value >= MIN_AWAY_MINUTES && value <= MAX_AWAY_MINUTES;
}
