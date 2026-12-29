/** The face check has its own "when may it run" choice, starting from the single one all background AI once shared. */
import { describe, it, expect, beforeEach } from 'vitest';
import { createBackgroundAiPolicies, type BackgroundAiPolicyDeps } from '../../../../electron/core/services/BackgroundAiPolicy';

let flags: Map<string, string>;
const deps: BackgroundAiPolicyDeps = {
    readFlag: key => flags.get(key) ?? null,
    writeFlag: (key, value) => { flags.set(key, value); },
    idleSeconds: () => 0,
};

describe('the face check setting', () => {
    beforeEach(() => { flags = new Map(); });

    it('starts from the shared choice saved before, so "off" stays off', () => {
        flags.set('background_ai_mode', 'off');
        flags.set('background_ai_away_minutes', '15');

        const { faceCheck } = createBackgroundAiPolicies(deps);

        expect(faceCheck.getSettings()).toEqual({ mode: 'off', awayMinutes: 15 });
        expect(faceCheck.isHeld()).toBe(true);
    });

    it('keeps its own choice over the old one at the next start', () => {
        flags.set('background_ai_mode', 'off');
        createBackgroundAiPolicies(deps).faceCheck.setMode('away');

        expect(createBackgroundAiPolicies(deps).faceCheck.getSettings().mode).toBe('away');
    });
});
