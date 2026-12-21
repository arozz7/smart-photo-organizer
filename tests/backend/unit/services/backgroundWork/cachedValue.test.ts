import { describe, it, expect, vi } from 'vitest';
import { cachedValue, createHeavyGate } from '../../../../../electron/core/services/backgroundWork/cachedValue';

describe('cachedValue', () => {
    it('reads once and reuses the value until it is older than the time allowed', () => {
        let now = 0;
        const read = vi.fn(() => 10);
        const cached = cachedValue(read, 60_000, () => now);

        cached();
        now = 59_999;
        cached();

        expect(read).toHaveBeenCalledTimes(1);
    });

    it('reads again after the time allowed', () => {
        let now = 0;
        const read = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(7);
        const cached = cachedValue(read, 60_000, () => now);

        cached();
        now = 60_000;

        expect(cached()).toBe(7);
    });

    it('keeps the last value when a new read fails, and tries again next time', () => {
        let now = 0;
        const read = vi.fn().mockReturnValueOnce(10).mockImplementationOnce(() => { throw new Error('closed'); }).mockReturnValueOnce(4);
        const cached = cachedValue(read, 100, () => now);

        cached();
        now = 100;
        expect(cached()).toBe(10);
        expect(cached()).toBe(4);
    });

    it('has no value when the first read fails', () => {
        expect(cachedValue(() => { throw new Error('closed'); }, 100, () => 0)()).toBeNull();
    });

    describe('with a gate for heavy reads', () => {
        it('does not read while the gate is closed, and returns the old value (or none)', () => {
            const read = vi.fn(() => 5);
            const closed = { tryEnter: () => false };

            expect(cachedValue(read, 100, () => 0, closed)()).toBeNull();
            expect(read).not.toHaveBeenCalled();
        });

        it('reads when the gate lets it in, and keeps the value afterwards without asking the gate', () => {
            const tryEnter = vi.fn(() => true);
            const cached = cachedValue(() => 5, 100, () => 0, { tryEnter });

            cached();
            cached();

            expect(tryEnter).toHaveBeenCalledTimes(1);
        });
    });
});

describe('createHeavyGate', () => {
    it('lets one heavy read in, then closes until the gap has passed', () => {
        let now = 1000;
        const gate = createHeavyGate(2000, () => now);

        expect(gate.tryEnter()).toBe(true);
        now = 2999;
        expect(gate.tryEnter()).toBe(false);
        now = 3000;
        expect(gate.tryEnter()).toBe(true);
    });
});
