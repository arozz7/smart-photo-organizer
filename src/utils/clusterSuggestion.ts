import { clusterMaySuggest, isSuggestible } from '../../electron/core/services/suggestionEligibility';
import { agreedPerson } from '../../electron/core/services/suggestionAgreement';

interface SuggestibleFace {
    id: number;
    pose_yaw?: number | null;
    suggested_person_id?: number | null;
    match_distance?: number | null;
}

export interface ClusterSuggestion {
    personId: number;
    personName: string;
    similarity: number;
    /** How many of the faces looked at agree on this person, and how many were looked at (absent when the main process worked it out). */
    agreeing?: number;
    sampled?: number;
}

/**
 * The faces of a group a person may be suggested from: its forward-facing faces, and none at all when most of the group
 * is turned away from the camera (such faces look alike to the model and match somebody by chance).
 */
export function suggestionBasis<F extends SuggestibleFace>(faces: F[]): F[] {
    const yawById = new Map(faces.map(face => [face.id, face.pose_yaw]));
    if (!clusterMaySuggest(faces.map(face => face.id), id => yawById.get(id))) return [];
    return faces.filter(face => isSuggestible(face.pose_yaw));
}

/** Matches the engine answers with at or below this similarity are chance, and do not count as a vote. */
const MIN_LIVE_SIMILARITY = 0.6;

/** The person most of the group's stored matches point to, when enough of its forward-facing faces agree (see `agreedPerson`). */
export function storedClusterSuggestion(faces: SuggestibleFace[], people: { id: number; name: string }[]): ClusterSuggestion | null {
    const basis = suggestionBasis(faces);
    const agreed = agreedPerson(basis.map(face => face.suggested_person_id));
    const person = agreed && people.find(p => p.id === agreed.personId);
    if (!agreed || !person) return null;

    const bestDistance = Math.min(...basis
        .filter(face => face.suggested_person_id === person.id && face.match_distance !== undefined && face.match_distance !== null)
        .map(face => face.match_distance || 1));
    return { personId: person.id, personName: person.name, similarity: 1 / (1 + bestDistance), agreeing: agreed.agreeing, sampled: agreed.sampled };
}

export interface LiveMatch {
    personId?: number | null;
    similarity: number;
}

/** The person a spread sample of the group was matched to by the engine, when enough of the sample agree. One result per sampled face (null: no match). */
export function liveClusterSuggestion(results: ReadonlyArray<LiveMatch | null | undefined>, people: { id: number; name: string }[]): ClusterSuggestion | null {
    const votes = results.map(result => (result && result.similarity > MIN_LIVE_SIMILARITY ? result.personId : null));
    const agreed = agreedPerson(votes);
    const person = agreed && people.find(p => p.id === agreed.personId);
    if (!agreed || !person) return null;

    const similarity = Math.max(...results.filter(result => result && result.personId === person.id).map(result => result!.similarity));
    return { personId: person.id, personName: person.name, similarity, agreeing: agreed.agreeing, sampled: agreed.sampled };
}
