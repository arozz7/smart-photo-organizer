import { describe, it, expect } from 'vitest';
import { setAppearanceSchema } from '../../../electron/ipc/appearanceHandlers';

describe('setAppearanceSchema', () => {
    it.each(['graphite', 'sand', 'system'])('accepts %s', choice => {
        expect(setAppearanceSchema.safeParse({ appearance: choice }).success).toBe(true);
    });

    it.each([{ appearance: 'dark' }, { appearance: 1 }, {}, { appearance: 'sand', extra: 1 }, 'sand', null])('rejects %j', payload => {
        expect(setAppearanceSchema.safeParse(payload).success).toBe(false);
    });
});
