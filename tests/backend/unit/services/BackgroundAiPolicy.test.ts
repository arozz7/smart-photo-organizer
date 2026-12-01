import { describe, it, expect, beforeEach } from 'vitest';
import { BackgroundAiPolicy, type BackgroundAiPolicyDeps } from '../../../../electron/core/services/BackgroundAiPolicy';

function makeWorld() {
    const world = {
        flags: new Map<string, string>(),
        idleSeconds: 0,
        deps: undefined as unknown as BackgroundAiPolicyDeps,
    };
    world.deps = {
        readFlag: key => world.flags.get(key) ?? null,
        writeFlag: (key, value) => { world.flags.set(key, value); },
        idleSeconds: () => world.idleSeconds,
    };
    return world;
}

describe('BackgroundAiPolicy', () => {
    let world: ReturnType<typeof makeWorld>;
    let policy: BackgroundAiPolicy;
    beforeEach(() => {
        world = makeWorld();
        policy = new BackgroundAiPolicy(world.deps);
    });

    it('runs only while the user is away, after five minutes, unless chosen otherwise', () => {
        expect(policy.getSettings()).toEqual({ mode: 'away', awayMinutes: 5 });

        world.idleSeconds = 299;
        expect(policy.isHeld()).toBe(true);

        world.idleSeconds = 300;
        expect(policy.isHeld()).toBe(false);
    });

    it('never holds the work in "always" and always holds it in "off"', () => {
        policy.setMode('always');
        expect(policy.isHeld()).toBe(false);

        policy.setMode('off');
        world.idleSeconds = 99_999;
        expect(policy.isHeld()).toBe(true);
    });

    it('uses the chosen away time', () => {
        expect(policy.setAwayMinutes(1)).toBe(true);
        world.idleSeconds = 60;

        expect(policy.isHeld()).toBe(false);
    });

    it('refuses an unknown mode or a bad away time and changes nothing', () => {
        expect(policy.setMode('sometimes')).toBe(false);
        expect(policy.setAwayMinutes(0)).toBe(false);
        expect(policy.setAwayMinutes(2.5)).toBe(false);

        expect(policy.getSettings()).toEqual({ mode: 'away', awayMinutes: 5 });
    });

    it('ignores damaged saved values', () => {
        world.flags.set('background_ai_mode', 'banana');
        world.flags.set('background_ai_away_minutes', 'banana');

        expect(policy.getSettings()).toEqual({ mode: 'away', awayMinutes: 5 });
    });
});
