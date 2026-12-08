import { describe, it, expect } from 'vitest';
import { suggestionBasis, storedClusterSuggestion, liveClusterSuggestion } from '../../../../src/utils/clusterSuggestion';

const face = (id: number, pose_yaw: number | null, suggested_person_id?: number, match_distance?: number) =>
    ({ id, pose_yaw, suggested_person_id, match_distance });
const people = [{ id: 7, name: 'Pat' }, { id: 8, name: 'Sam' }];

describe('suggestionBasis', () => {
    it('is the forward-facing faces of a group that mostly faces the camera', () => {
        const faces = [face(1, 0), face(2, 20), face(3, 80)];

        expect(suggestionBasis(faces).map(f => f.id)).toEqual([1, 2]);
    });

    it('is empty for a group that mostly turns away (backs of heads, ears)', () => {
        const faces = [face(1, 0), face(2, 80), face(3, -85), face(4, null)];

        expect(suggestionBasis(faces)).toEqual([]);
    });
});

describe('storedClusterSuggestion', () => {
    it('suggests the person most of the group was already matched to, using the closest distance', () => {
        const faces = [face(1, 0, 7, 0.5), face(2, 10, 7, 0.3), face(3, 5, 7, 0.2), face(4, 0, 8, 0.2)];

        expect(storedClusterSuggestion(faces, people)).toEqual({ personId: 7, personName: 'Pat', similarity: 1 / (1 + 0.2), agreeing: 3, sampled: 4 });
    });

    it('suggests nobody when a single face of a large group carries a match', () => {
        const faces = [face(1, 0, 7, 0.3), ...Array.from({ length: 9 }, (_, i) => face(i + 2, 0))];

        expect(storedClusterSuggestion(faces, people)).toBeNull();
    });

    it('ignores stored matches on turned-away faces', () => {
        const faces = [face(1, 0), face(2, 5), face(3, 10), face(4, 90, 8, 0.4), face(5, 90, 8, 0.4)];

        expect(storedClusterSuggestion(faces, people)).toBeNull();
    });

    it('gives nothing for a group of turned-away faces even when all carry a stored match', () => {
        const faces = [face(1, 90, 7, 0.4), face(2, -70, 7, 0.4)];

        expect(storedClusterSuggestion(faces, people)).toBeNull();
    });

    it('gives nothing when the matched person is not in the list', () => {
        expect(storedClusterSuggestion([face(1, 0, 99, 0.4)], people)).toBeNull();
    });
});

describe('liveClusterSuggestion', () => {
    const match = (personId: number, similarity: number) => ({ personId, similarity });

    it('suggests the person most of the sampled faces matched, with how many agreed', () => {
        const results = [match(7, 0.7), match(7, 0.8), match(7, 0.65), null];

        expect(liveClusterSuggestion(results, people)).toEqual({ personId: 7, personName: 'Pat', similarity: 0.8, agreeing: 3, sampled: 4 });
    });

    it('suggests nobody when one lucky face of the sample matched', () => {
        const results = [match(7, 0.9), ...new Array(9).fill(null)];

        expect(liveClusterSuggestion(results, people)).toBeNull();
    });

    it('does not count a weak match (similarity 0.6 or less) as a vote', () => {
        const results = [match(7, 0.55), match(7, 0.6), match(7, 0.59)];

        expect(liveClusterSuggestion(results, people)).toBeNull();
    });
});
