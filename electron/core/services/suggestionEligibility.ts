/**
 * Which faces may be the basis of a "this looks like <person>" suggestion.
 *
 * A face turned far from the camera (side view, back of the head, an ear) shows too little of the face for the model's
 * numbers to mean anything: such faces look alike to each other and land near some person by chance. A group of them must
 * never be offered as a person's. Shared by the main process and the window.
 */

/** Largest head turn, in degrees to either side, for which a face is still used to suggest a person. */
export const SUGGESTION_MAX_YAW = 45;

/** A group may carry a suggestion only when more than this share of its faces are suggestible. */
const MIN_SUGGESTIBLE_SHARE = 0.5;

export function isSuggestible(yaw: number | null | undefined): boolean {
    return typeof yaw === 'number' && Math.abs(yaw) <= SUGGESTION_MAX_YAW;
}

/** The ids whose face may be used for a suggestion, in the order given. */
export function suggestibleOnly(ids: number[], yawOf: (id: number) => number | null | undefined): number[] {
    return ids.filter(id => isSuggestible(yawOf(id)));
}

/** True when most of the group's faces look toward the camera. */
export function clusterMaySuggest(ids: number[], yawOf: (id: number) => number | null | undefined): boolean {
    if (ids.length === 0) return false;
    return suggestibleOnly(ids, yawOf).length / ids.length > MIN_SUGGESTIBLE_SHARE;
}
