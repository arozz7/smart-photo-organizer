import { describe, it, expect, vi } from 'vitest';
import { cachedCount } from '../../../../../electron/core/services/backgroundWork/cachedCount';

describe('cachedCount', () => {
    it('counts once and reuses the number until it is older than the time allowed', () => {
        let now = 0;
        const count = vi.fn(() => 10);
        const read = cachedCount(count, 60_000, () => now);

        read();
        now = 59_999;
        read();

        expect(count).toHaveBeenCalledTimes(1);
    });

    it('counts again after the time allowed', () => {
        let now = 0;
        const count = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(7);
        const read = cachedCount(count, 60_000, () => now);

        read();
        now = 60_000;

        expect(read()).toBe(7);
    });

    it('keeps the last number when a new count fails, and tries again next time', () => {
        let now = 0;
        const count = vi.fn().mockReturnValueOnce(10).mockImplementationOnce(() => { throw new Error('closed'); }).mockReturnValueOnce(4);
        const read = cachedCount(count, 100, () => now);

        read();
        now = 100;
        expect(read()).toBe(10);
        expect(read()).toBe(4);
    });

    it('has no number when the first count fails', () => {
        const read = cachedCount(() => { throw new Error('closed'); }, 100, () => 0);

        expect(read()).toBeNull();
    });
});
