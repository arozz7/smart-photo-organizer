import { useCallback, useEffect, useMemo, useState } from 'react'
import { usePeople } from '../context/PeopleContext'
import { useToast } from '../context/ToastContext'
import { useClusterController } from './useClusterController'
import { removalMessage, removeFaces as removeFacesForGood } from '../utils/removeFaces'

/** The share of a group that must look like non-faces, unless the owner chooses another. */
export const DEFAULT_MIN_SHARE = 0.8

export interface JunkGroup {
    faceIds: number[]
    share: number
}

interface Answer {
    success: boolean
    error?: string
    ready?: boolean
    groups?: JunkGroup[]
}

const plural = (count: number) => `${count.toLocaleString('en-US')} ${count === 1 ? 'face' : 'faces'}`
const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

/**
 * Edge Cases > Check > Whole groups: the Review Needed groups where most faces look like non-faces, for dealing with a whole group at once.
 * It loads while its reason is open. Ignore (undone in Set aside) and Remove (for good, the component asks first) act on faces the owner chose.
 */
export function useJunkGroups({ enabled, onReviewChanged }: { enabled: boolean; onReviewChanged?: () => void }) {
    const { refreshUnassignedCount } = usePeople()
    const { addToast } = useToast()

    /** Null until the first answer; false when Review Needed has not made its groups yet. */
    const [ready, setReady] = useState<boolean | null>(null)
    const [groups, setGroups] = useState<JunkGroup[]>([])
    const [minShare, setMinShare] = useState(DEFAULT_MIN_SHARE)
    const [loading, setLoading] = useState(false)
    const [busy, setBusy] = useState(false)

    const clusters = useMemo(() => groups.map(group => ({ faces: group.faceIds })), [groups])
    const controller = useClusterController({ clusters, pageSize: 50 })
    // The controller's own clear and remove functions are new on every render; the setter is stable, so loading does not loop.
    const { setSelectedFaceIds } = controller
    const faceCount = useMemo(() => groups.reduce((sum, group) => sum + group.faceIds.length, 0), [groups])

    const reload = useCallback(async () => {
        setLoading(true)
        setSelectedFaceIds(new Set())
        try {
            const answer = await window.ipcRenderer.invoke('junk:list', { minShare }) as Answer
            if (answer?.success) {
                setReady(answer.ready ?? false)
                setGroups(answer.groups ?? [])
            } else {
                addToast({ type: 'error', description: `Could not look for whole groups: ${answer?.error ?? 'unknown error'}` })
            }
        } catch (error) {
            addToast({ type: 'error', description: `Could not look for whole groups: ${message(error)}` })
        }
        setLoading(false)
    }, [minShare, addToast, setSelectedFaceIds])

    useEffect(() => { if (enabled) void reload() }, [enabled, reload])

    /** The faces are gone from Review Needed: take them out of the groups and the selection, and tell the page. */
    const afterChange = useCallback((ids: number[]) => {
        const gone = new Set(ids)
        setGroups(prev => prev.map(group => ({ ...group, faceIds: group.faceIds.filter(id => !gone.has(id)) })).filter(group => group.faceIds.length > 0))
        setSelectedFaceIds(prev => new Set([...prev].filter(id => !gone.has(id))))
        onReviewChanged?.()
        void refreshUnassignedCount()
    }, [setSelectedFaceIds, onReviewChanged, refreshUnassignedCount])

    /** Ignore: hides the faces but keeps their data; Set aside > Ignored brings them back. */
    const ignoreFaces = useCallback(async (ids: number[]) => {
        if (ids.length === 0 || busy) return
        setBusy(true)
        try {
            const answer = await window.ipcRenderer.invoke('db:ignoreFaces', ids) as { success: boolean; error?: string }
            if (!answer?.success) {
                addToast({ type: 'error', description: `Could not ignore the faces: ${answer?.error ?? 'unknown error'}` })
            } else {
                afterChange(ids)
                addToast({ type: 'success', description: `Ignored ${plural(ids.length)}. They are in Set aside > Ignored.` })
            }
        } catch (error) {
            addToast({ type: 'error', description: `Could not ignore the faces: ${message(error)}` })
        }
        setBusy(false)
    }, [busy, addToast, afterChange])

    /** Remove: not a face. Deletes the faces' data for good; the caller has asked the owner first. */
    const removeFaces = useCallback(async (ids: number[]) => {
        if (ids.length === 0 || busy) return
        setBusy(true)
        const result = await removeFacesForGood(ids)
        if (result.success) {
            afterChange(ids)
            addToast({ type: 'success', description: removalMessage(result) })
        } else {
            addToast({ type: 'error', description: `Could not remove the faces: ${result.error ?? 'unknown error'}` })
        }
        setBusy(false)
    }, [busy, addToast, afterChange])

    return { ready, groups, faceCount, minShare, setMinShare, loading, busy, controller, ignoreFaces, removeFaces, reload }
}

export type JunkGroupsController = ReturnType<typeof useJunkGroups>
