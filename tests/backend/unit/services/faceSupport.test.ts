import { describe, it, expect } from 'vitest';
import { findUnsupportedFaces, MIN_REFERENCE_FACES, SUPPORT_LIMIT } from '../../../../electron/core/services/faceSupport';

/** A direction in a plane, `degrees` round it; the distance between two grows with the angle (60 degrees apart = 1.0). */
const at = (degrees: number, length = 20) => [Math.cos((degrees * Math.PI) / 180) * length, Math.sin((degrees * Math.PI) / 180) * length, 0];
const faces = (...degrees: number[]) => degrees.map((d, i) => ({ id: i + 1, descriptor: at(d) }));

describe('findUnsupportedFaces', () => {
    it('keeps a face that closely resembles three confirmed faces, however far it is from the average of all of them', () => {
        // Arrange: a person at two ages, far apart (0 and 150 degrees), most photos at the first
        const references = faces(0, 2, 4, 6, 8, 10, 150, 152, 154);
        const candidates = [{ id: 100, descriptor: at(151) }];

        expect(findUnsupportedFaces(candidates, references)).toEqual([]);
    });

    it('flags a face with fewer than three close confirmed faces, with its distance to the third closest', () => {
        const references = faces(0, 2, 4, 6);
        const candidates = [{ id: 100, descriptor: at(180) }];

        const [flagged] = findUnsupportedFaces(candidates, references);

        expect(flagged.id).toBe(100);
        expect(flagged.distance).toBeGreaterThan(SUPPORT_LIMIT);
        expect(flagged.distance).toBeCloseTo(2 * Math.sin((178 / 2) * Math.PI / 180), 5); // the third closest confirmed face is the one at 2 degrees
    });

    it('is not satisfied by two lookalikes', () => {
        const references = faces(0, 2, 4, 6, 180, 182);

        expect(findUnsupportedFaces([{ id: 100, descriptor: at(181) }], references)).toHaveLength(1);
    });

    it('does not let a confirmed face vouch for itself', () => {
        // Face 7 is confirmed, has two lookalikes besides itself, and nothing else near
        const references = faces(0, 2, 4, 6, 180, 182, 184);

        const flagged = findUnsupportedFaces([references[6]], references);

        expect(flagged.map(f => f.id)).toEqual([7]);
    });

    it('compares directions only, so the length of an embedding does not matter', () => {
        const references = faces(0, 2, 4, 6);

        expect(findUnsupportedFaces([{ id: 100, descriptor: at(3, 1) }], references)).toEqual([]);
    });

    it('needs enough confirmed faces to be used at all', () => {
        expect(MIN_REFERENCE_FACES).toBe(4);
    });
});
