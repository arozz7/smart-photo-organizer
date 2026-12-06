import { describe, it, expect } from 'vitest';
import { agreedPerson, spreadSample } from '../../../../electron/core/services/suggestionAgreement';

describe('agreedPerson', () => {
    it('names the person most of the sampled faces were matched to', () => {
        expect(agreedPerson([7, 7, 7, 7, null, 8])).toEqual({ personId: 7, agreeing: 4, sampled: 6 });
    });

    it('names nobody when one lucky face matches in a large group', () => {
        const votes = [7, ...new Array(19).fill(null)];

        expect(agreedPerson(votes)).toBeNull();
    });

    it('names nobody when fewer than half of the faces agree', () => {
        expect(agreedPerson([7, 7, 7, 8, 8, 9, null, null])).toBeNull();
    });

    it('needs three agreeing faces in a large group even when they are half of it', () => {
        expect(agreedPerson([7, 7, null, null])).toBeNull();
        expect(agreedPerson([7, 7, 7, null, null, null])).toEqual({ personId: 7, agreeing: 3, sampled: 6 });
    });

    it('needs every face of a very small group to agree', () => {
        expect(agreedPerson([7, 7])).toEqual({ personId: 7, agreeing: 2, sampled: 2 });
        expect(agreedPerson([7, null])).toBeNull();
        expect(agreedPerson([7, 7, 8])).toBeNull();
    });

    it('names nobody for an empty sample', () => {
        expect(agreedPerson([])).toBeNull();
    });
});

describe('spreadSample', () => {
    it('keeps a short list whole', () => {
        expect(spreadSample([1, 2, 3], 5)).toEqual([1, 2, 3]);
    });

    it('takes evenly spaced items across the whole list, not the first ones', () => {
        const items = Array.from({ length: 100 }, (_, i) => i);
        const sample = spreadSample(items, 4);

        expect(sample).toHaveLength(4);
        expect(sample[0]).toBe(0);
        expect(sample[3]).toBeGreaterThanOrEqual(75);
    });
});
