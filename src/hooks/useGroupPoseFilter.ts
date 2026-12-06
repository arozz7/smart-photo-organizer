import { useEffect, useMemo, useState } from 'react'
import { useToast } from '../context/ToastContext'
import { filterGroupsByPose, type PoseFilterMode, type ShownGroup } from '../utils/poseFilter'

/** Faces asked about per request (the main process allows 20,000). */
const CHUNK = 20000

interface YawResponse {
    success: boolean
    error?: string
    yaws?: Record<number, number | null>
}

/**
 * The groups of Review Needed narrowed to the Pose buttons' choice. The head angles of the faces are read once (only when a mode other than
 * All Poses is on) and kept; changing the mode afterwards needs no new request. Until they are read, `ready` is false and no group is shown;
 * if they cannot be read the groups are shown unfiltered and the user is told.
 */
export function useGroupPoseFilter<T extends { faces: number[] }>(groups: T[], mode: PoseFilterMode): { groups: ShownGroup<T>[]; ready: boolean } {
    const { addToast } = useToast()
    const [yaws, setYaws] = useState<Map<number, number | null>>(new Map())
    const [failed, setFailed] = useState(false)

    const missing = useMemo(() => {
        if (mode === 'all') return []
        const wanted = new Set<number>()
        for (const group of groups) for (const id of group.faces) if (!yaws.has(id)) wanted.add(id)
        return [...wanted]
    }, [groups, mode, yaws])

    useEffect(() => {
        if (missing.length === 0) return
        let cancelled = false
        void (async () => {
            const found = new Map<number, number | null>()
            for (let start = 0; start < missing.length; start += CHUNK) {
                const ids = missing.slice(start, start + CHUNK)
                const response = (await window.ipcRenderer.invoke('faces:getYaws', { ids })) as YawResponse
                if (!response.success || !response.yaws) {
                    if (!cancelled) {
                        setFailed(true)
                        addToast({ type: 'error', description: `Could not read the head angles, so the Pose buttons are not applied: ${response.error ?? 'unknown error'}` })
                    }
                    return
                }
                // A face the main process does not know is recorded as unknown, so it is not asked about again.
                for (const id of ids) found.set(id, response.yaws[id] ?? null)
            }
            if (!cancelled) setYaws(previous => new Map([...previous, ...found]))
        })()
        return () => { cancelled = true }
    }, [missing, addToast])

    const ready = mode === 'all' || failed || missing.length === 0
    const shown = useMemo(
        () => (ready ? filterGroupsByPose(groups, id => yaws.get(id), failed ? 'all' : mode) : []),
        [ready, groups, yaws, mode, failed],
    )
    return { groups: shown, ready }
}
