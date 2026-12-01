import { describe, it, expect, vi, beforeEach } from 'vitest';

const { faces, confirmed } = vi.hoisted(() => ({ faces: vi.fn(), confirmed: vi.fn() }));

vi.mock('../../../../electron/logger', () => ({ default: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));
vi.mock('../../../../electron/data/repositories/FaceRepository', () => ({
    FaceRepository: { getFacesWithDescriptorsByPerson: faces, getConfirmedFaces: confirmed },
}));
vi.mock('../../../../electron/data/repositories/PersonRepository', () => ({
    PersonRepository: { getPersonWithDescriptor: () => ({ id: 1, name: 'A' }) },
}));

import { FaceOutlierService } from '../../../../electron/core/services/FaceOutlierService';

const at = (degrees: number) => [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180), 0];

/** Faces of one person: [id, angle, confirmed]. */
function seed(rows: [number, number, boolean][]) {
    faces.mockReturnValue(rows.map(([id, degrees, isConfirmed]) => ({
        id, descriptor: Buffer.from(new Float32Array(at(degrees)).buffer), blur_score: null, is_confirmed: isConfirmed ? 1 : 0,
        box_json: '{"x":1,"y":2,"width":3,"height":4}', photo_id: id, file_path: `${id}.jpg`, preview_cache_path: null, width: 10, height: 10,
    })));
    confirmed.mockReturnValue(rows.filter(r => r[2]).map(([id, degrees]) => ({ id, descriptor: at(degrees) })));
}

/** A person at two ages (around 0 and around 130 degrees), most confirmed photos at the first. */
const TWO_AGES: [number, number, boolean][] = [
    ...[0, 2, 4, 6, 8, 10, 12, 14, 16, 18].map((d, i): [number, number, boolean] => [i + 1, d, true]),
    [11, 130, true], [12, 132, true], [13, 134, true], [14, 136, true],
];

describe('FaceOutlierService', () => {
    beforeEach(() => vi.clearAllMocks());

    it('audit: keeps the confirmed faces of a second age, and flags the one that resembles none', () => {
        seed([...TWO_AGES, [99, 250, true]]);

        const result = FaceOutlierService.findOutliersForPerson(1, 0.85, true);

        expect(result.outliers.map(o => o.faceId)).toEqual([99]);
        expect(result.threshold).toBe(1);
        expect(result.outliers[0]).toMatchObject({ is_confirmed: true, photo_id: 99, box: { x: 1, y: 2, width: 3, height: 4 } });
    });

    it('regular check: judges only unconfirmed faces, the same way', () => {
        seed([...TWO_AGES, [97, 133, false], [98, 250, false], [99, 255, true]]);

        const result = FaceOutlierService.findOutliersForPerson(1);

        expect(result.outliers.map(o => o.faceId)).toEqual([98]);
    });

    it('lists the least alike first', () => {
        seed([...TWO_AGES, [98, 215, false], [99, 255, false]]);

        expect(FaceOutlierService.findOutliersForPerson(1).outliers.map(o => o.faceId)).toEqual([99, 98]);
    });

    it('with fewer than four confirmed faces, compares with their average as before', () => {
        seed([[1, 0, true], [2, 2, true], [3, 4, false], [4, 180, false]]);

        const result = FaceOutlierService.findOutliersForPerson(1);

        expect(result.outliers.map(o => o.faceId)).toEqual([4]);
        expect(result.threshold).toBeLessThan(1);
    });
});
