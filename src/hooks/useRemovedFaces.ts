import { useCallback, useEffect, useMemo, useState } from 'react'
import { usePeople } from '../context/PeopleContext'
import { useToast } from '../context/ToastContext'
import { useListSelection } from './useListSelection'

/** Faces loaded per page of the Removed list. */
export const PAGE_SIZE = 150
/** The most faces one restore call takes (each photo is scanned again). */
export const RESTORE_CHUNK_SIZE = 200

export type RemovedSource = 'all' | 'user' | 'background_verification'

export interface RemovedTile {
    faceId: number
    photoId: number
    box: { x: number; y: number; width: number; height: number }
    score: number | null
    /** Who ignored the face before it was removed. */
    source: 'user' | 'background_verification'
    removedAt: string
    filePath: string | null
    previewPath: string | null
    photoWidth: number | null
    photoHeight: number | null
}

export interface RemovedCounts { total: number; user: number; background: number }

interface Answer {
    success: boolean
    error?: string
    faces?: RemovedTile[]
    counts?: RemovedCounts
    restored?: number
    photos?: number
}

async function call(channel: string, payload?: unknown): Promise<Answer> {
    try {
        return (await window.ipcRenderer.invoke(channel, payload)) as Answer
    } catch (error) {
        return { success: false, error: error instanceof Error ? error.message : String(error) }
    }
}

const plural = (count: number) => `${count} ${count === 1 ? 'face' : 'faces'}`

/** The Removed list (Edge Cases): faces removed as "not a face", read only, with Restore. It loads while its tab is open. */
export function useRemovedFaces({ enabled, onReviewChanged }: { enabled: boolean; onReviewChanged?: () => void }) {
    const { refreshUnassignedCount } = usePeople()
    const { addToast } = useToast()

    const [tiles, setTiles] = useState<RemovedTile[]>([])
    const [counts, setCounts] = useState<RemovedCounts | null>(null)
    const [source, setSourceState] = useState<RemovedSource>('all')
    const [loading, setLoading] = useState(false)
    const [busy, setBusy] = useState(false)
    const tileIds = useMemo(() => tiles.map(tile => tile.faceId), [tiles])
    const { selectedIds, setSelectedIds, toggle, selectAllLoaded, selectNone, addToSelection } = useListSelection(tileIds)

    const reload = useCallback(async (which: RemovedSource) => {
        setLoading(true)
        setSelectedIds(new Set())
        const answer = await call('removed:list', { source: which, offset: 0, limit: PAGE_SIZE })
        if (answer.success && answer.faces) {
            setTiles(answer.faces)
            if (answer.counts) setCounts(answer.counts)
        } else {
            addToast({ type: 'error', description: `Could not load the removed faces: ${answer.error ?? 'unknown error'}` })
        }
        setLoading(false)
    }, [addToast, setSelectedIds])

    useEffect(() => { if (enabled) void reload(source) }, [enabled, source, reload])

    const total = counts ? (source === 'all' ? counts.total : source === 'user' ? counts.user : counts.background) : 0

    const loadMore = useCallback(async (): Promise<number[]> => {
        if (loading) return []
        setLoading(true)
        const answer = await call('removed:list', { source, offset: tiles.length, limit: PAGE_SIZE })
        let added: number[] = []
        if (answer.success && answer.faces) {
            const shown = new Set(tiles.map(tile => tile.faceId))
            const fresh = answer.faces.filter(face => !shown.has(face.faceId))
            added = fresh.map(face => face.faceId)
            setTiles(prev => [...prev, ...fresh])
        } else {
            addToast({ type: 'error', description: `Could not load more faces: ${answer.error ?? 'unknown error'}` })
        }
        setLoading(false)
        return added
    }, [loading, source, tiles, addToast])

    const loadMoreAndSelect = useCallback(async () => { addToSelection(await loadMore()) }, [loadMore, addToSelection])

    const setSource = useCallback((next: RemovedSource) => setSourceState(next), [])

    /** Gives the selected faces back to the scan: they are found again with new descriptions and return to Review Needed. */
    const restoreSelected = useCallback(async () => {
        if (selectedIds.size === 0 || busy) return
        setBusy(true)
        const ids = [...selectedIds]
        let restored = 0
        let photos = 0
        for (let start = 0; start < ids.length; start += RESTORE_CHUNK_SIZE) {
            const answer = await call('removed:restore', { ids: ids.slice(start, start + RESTORE_CHUNK_SIZE) })
            if (!answer.success) {
                addToast({ type: 'error', description: `Could not restore the faces: ${answer.error ?? 'unknown error'}` })
                break
            }
            restored += answer.restored ?? 0
            photos += answer.photos ?? 0
        }
        if (restored > 0) {
            const gone = new Set(ids)
            setTiles(prev => prev.filter(tile => !gone.has(tile.faceId)))
            setSelectedIds(new Set())
            setCounts(prev => (prev ? { ...prev, total: Math.max(0, prev.total - restored) } : prev))
            addToast({ type: 'success', description: `Restored ${plural(restored)}. ${photos} ${photos === 1 ? 'photo is' : 'photos are'} scanned again; the faces appear in Review Needed when found.` })
            void refreshUnassignedCount()
            onReviewChanged?.()
        }
        setBusy(false)
    }, [selectedIds, busy, addToast, setSelectedIds, refreshUnassignedCount, onReviewChanged])

    return { tiles, counts, source, setSource, total, hasMore: tiles.length < total, loading, busy, selectedIds, toggle, selectAllLoaded, selectNone, loadMore, loadMoreAndSelect, restoreSelected }
}

export type RemovedFacesController = ReturnType<typeof useRemovedFaces>
