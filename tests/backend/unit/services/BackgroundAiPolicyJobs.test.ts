/** Captions and the face check each have their own "when may it run" choice, starting from the single one saved before. */
import { describe, it, expect, beforeEach } from 'vitest';
import { createBackgroundAiPolicies, type BackgroundAiPolicyDeps } from '../../../../electron/core/services/BackgroundAiPolicy';

let flags: Map<string, string>;
const deps: BackgroundAiPolicyDeps = {
    readFlag: key => flags.get(key) ?? null,
    writeFlag: (key, value) => { flags.set(key, value); },
    idleSeconds: () => 0,
};

describe('separate settings for captions and the face check', () => {
    beforeEach(() => { flags = new Map(); });

    it('starts both from the single choice saved before, so "off" stays off', () => {
        flags.set('background_ai_mode', 'off');
        flags.set('background_ai_away_minutes', '15');

        const { captions, faceCheck } = createBackgroundAiPolicies(deps);

        expect(captions.getSettings()).toEqual({ mode: 'off', awayMinutes: 15 });
        expect(faceCheck.getSettings()).toEqual({ mode: 'off', awayMinutes: 15 });
        expect(faceCheck.isHeld()).toBe(true);
    });

    it('does not turn the face check on when captions are turned on later', () => {
        flags.set('background_ai_mode', 'off');
        const { captions, faceCheck } = createBackgroundAiPolicies(deps);

        captions.setMode('always');

        expect(faceCheck.getSettings().mode).toBe('off');
        expect(createBackgroundAiPolicies(deps).faceCheck.getSettings().mode).toBe('off');
    });

    it('changes one without the other', () => {
        const { captions, faceCheck } = createBackgroundAiPolicies(deps);

        faceCheck.setMode('always');
        faceCheck.setAwayMinutes(30);

        expect(faceCheck.getSettings()).toEqual({ mode: 'always', awayMinutes: 30 });
        expect(captions.getSettings()).toEqual({ mode: 'away', awayMinutes: 5 });
    });

    it('keeps the face check\'s own choice over the old one at the next start', () => {
        flags.set('background_ai_mode', 'off');
        createBackgroundAiPolicies(deps).faceCheck.setMode('away');

        expect(createBackgroundAiPolicies(deps).faceCheck.getSettings().mode).toBe('away');
    });
});
