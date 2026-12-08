/** Which head turns the Pose buttons show: all, forward-facing (up to 30 degrees) or turned (over 45 degrees). */
export type PoseFilterMode = 'all' | 'frontal' | 'profile'

export const FRONTAL_MAX_YAW = 30
export const PROFILE_MIN_YAW = 45

/** Whether a face with this head angle belongs to the mode. An unknown angle counts as forward-facing. Faces between 30 and 45 degrees show only under All. */
export function matchesPose(yaw: number | null | undefined, mode: PoseFilterMode): boolean {
    if (mode === 'all') return true
    const absYaw = Math.abs(yaw ?? 0)
    return mode === 'frontal' ? absYaw <= FRONTAL_MAX_YAW : absYaw > PROFILE_MIN_YAW
}

/** A group as the list shows it: its faces narrowed to the mode, where it stood in the full list, and all its faces (their number is `size`). */
export type ShownGroup<T extends { faces: number[] }> = T & { originalIndex: number; size: number; allFaces: number[] }

/** Narrows each group to the faces of the mode and drops a group left with none. Positions and sizes refer to the full list. */
export function filterGroupsByPose<T extends { faces: number[] }>(
    groups: T[],
    yawOf: (faceId: number) => number | null | undefined,
    mode: PoseFilterMode,
): ShownGroup<T>[] {
    const shown: ShownGroup<T>[] = []
    groups.forEach((group, originalIndex) => {
        const faces = mode === 'all' ? group.faces : group.faces.filter(id => matchesPose(yawOf(id), mode))
        if (faces.length > 0) shown.push({ ...group, faces, originalIndex, size: group.faces.length, allFaces: group.faces })
    })
    return shown
}
