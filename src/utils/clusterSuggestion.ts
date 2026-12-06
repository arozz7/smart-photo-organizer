import { clusterMaySuggest, isSuggestible } from '../../electron/core/services/suggestionEligibility';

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

/** The person most of the group's stored matches point to, with the similarity of the closest one. */
export function storedClusterSuggestion(faces: SuggestibleFace[], people: { id: number; name: string }[]): ClusterSuggestion | null {
    const counts = new Map<number, number>();
    let bestId: number | null = null;
    let bestCount = 0;

    for (const face of suggestionBasis(faces)) {
        if (!face.suggested_person_id) continue;
        const count = (counts.get(face.suggested_person_id) ?? 0) + 1;
        counts.set(face.suggested_person_id, count);
        if (count > bestCount) {
            bestCount = count;
            bestId = face.suggested_person_id;
        }
    }

    const person = people.find(p => p.id === bestId);
    if (!person) return null;

    const bestDistance = Math.min(...suggestionBasis(faces)
        .filter(face => face.suggested_person_id === person.id && face.match_distance !== undefined && face.match_distance !== null)
        .map(face => face.match_distance || 1));
    return { personId: person.id, personName: person.name, similarity: 1 / (1 + bestDistance) };
}
