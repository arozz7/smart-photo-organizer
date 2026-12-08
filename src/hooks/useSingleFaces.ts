import { useCallback, useMemo, useState } from 'react'
import { usePeople } from '../context/PeopleContext'
import { useToast } from '../context/ToastContext'
import { useAlert } from '../context/AlertContext'
import { useBackgroundFaces, type NoiseCandidate } from './useBackgroundFaces'
import { useFetchedFaces } from './useFetchedFaces'
import type { Face } from '../types'

/** A face that has no group: one the grouping left alone, or one the background check marks as "likely background" (shown first). */
export type SingleFace = Face & { likelyBackground: boolean }

interface UseSingleFacesOptions {
    enabled: boolean
    /** Ids of the faces the grouping could not place in a group (from the Review Needed grouping). */
    ungroupableIds: number[]
    /** Review Needed no longer matches the faces (some were ignored or named here). */
    onReviewChanged: () => void
}

const PAGE_SIZE = 150
/** One ignore call carries at most this many ids (SQLite limits the number of values in one statement). */
const IGNORE_CHUNK = 2000

const toFace = (candidate: NoiseCandidate): SingleFace => ({
    id: candidate.faceId,
    photo_id: candidate.photo_id,
    person_id: null,
    box: candidate.box,
    file_path: candidate.file_path,
    preview_cache_path: candidate.preview_cache_path ?? undefined,
    width: candidate.photo_width,
    height: candidate.photo_height,
    likelyBackground: true,
})

/**
 * Review > Single faces: the faces without a group, as one list. Faces the background check marks as likely background come first.
 * Ignoring is reversible in Set aside > Ignored. The check is slow, so it starts only when this view is open.
 */
export function useSingleFaces({ enabled, ungroupableIds, onReviewChanged }: UseSingleFacesOptions) {
    const { loadFaces, loadPeople, refreshUnassignedCount } = usePeople()
    const { addToast } = useToast()
    const { showConfirm } = useAlert()
    const background = useBackgroundFaces({ enabled })
    const ungroupable = useFetchedFaces({ ids: ungroupableIds, enabled })

    const [gone, setGone] = useState<Set<number>>(new Set())
    const [selected, setSelected] = useState<Set<number>>(new Set())
    const [likelyShown, setLikelyShown] = useState(PAGE_SIZE)
    const [busy, setBusy] = useState(false)

    const likely = useMemo(() => background.candidates.filter(c => !gone.has(c.faceId)).map(toFace), [background.candidates, gone])
    const faces = useMemo<SingleFace[]>(() => {
        const likelyIds = new Set(likely.map(face => face.id))
        const rest = ungroupable.faces.filter((face: Face) => !likelyIds.has(face.id) && !gone.has(face.id)).map((face: Face) => ({ ...face, likelyBackground: false }))
        return [...likely.slice(0, likelyShown), ...rest]
    }, [likely, ungroupable.faces, likelyShown, gone])

    const total = useMemo(() => {
        const ids = new Set<number>(ungroupableIds)
        likely.forEach(face => ids.add(face.id))
        gone.forEach(id => ids.delete(id))
        return ids.size
    }, [ungroupableIds, likely, gone])

    const hasMore = likelyShown < likely.length || ungroupable.hasMore
    const loadMore = () => {
        if (likelyShown < likely.length) setLikelyShown(shown => shown + PAGE_SIZE)
        else ungroupable.loadMore()
    }

    const toggle = (id: number) => setSelected(prev => {
        const next = new Set(prev)
        if (!next.delete(id)) next.add(id)
        return next
    })
    const selectAllLoaded = () => setSelected(new Set(faces.map(face => face.id)))
    const clearSelection = () => setSelected(new Set())
    const selectedFaces = useMemo(() => faces.filter(face => selected.has(face.id)), [faces, selected])

    /** Faces that left this list (ignored or named): forget them here and mark Review Needed out of date. */
    const dropFaces = useCallback((ids: number[]) => {
        const left = new Set(ids)
        background.dropCandidates(ids)
        setGone(prev => new Set([...prev, ...ids]))
        setSelected(prev => new Set([...prev].filter(id => !left.has(id))))
        onReviewChanged()
        loadFaces({ unnamed: true })
        loadPeople()
        refreshUnassignedCount()
    }, [background.dropCandidates, onReviewChanged, loadFaces, loadPeople, refreshUnassignedCount])

    const ignoreNow = useCallback(async (ids: number[]) => {
        setBusy(true)
        try {
            for (let start = 0; start < ids.length; start += IGNORE_CHUNK) {
                await window.ipcRenderer.invoke('db:ignoreFaces', ids.slice(start, start + IGNORE_CHUNK))
            }
            dropFaces(ids)
            addToast({ type: 'success', description: `Ignored ${ids.length.toLocaleString('en-US')} ${ids.length === 1 ? 'face' : 'faces'}. Set aside > Ignored can bring them back.` })
        } catch (error) {
            console.error(error)
            addToast({ type: 'error', description: 'Could not ignore the faces.' })
        } finally {
            setBusy(false)
        }
    }, [dropFaces, addToast])

    const ignoreSelected = () => {
        const ids = [...selected]
        if (ids.length === 0) return
        showConfirm({
            title: 'Ignore Faces',
            description: `Ignore ${ids.length} ${ids.length === 1 ? 'face' : 'faces'}? They are hidden from unnamed faces and can be restored in Set aside > Ignored.`,
            confirmLabel: 'Ignore',
            variant: 'danger',
            onConfirm: () => ignoreNow(ids),
        })
    }

    /** Every face the background check marks (not only the ones shown). */
    const ignoreAllLikely = () => ignoreNow(likely.map(face => face.id))

    return {
        faces, total, hasMore, loadMore, busy,
        /** Faces marked likely background; unknown (undefined) until the check has run. */
        likelyCount: background.checked ? likely.length : undefined,
        likelySamples: likely.slice(0, 6),
        checking: background.loading,
        selected, selectedFaces, toggle, selectAllLoaded, clearSelection, ignoreSelected, ignoreAllLikely, dropFaces,
    }
}

export type SingleFacesController = ReturnType<typeof useSingleFaces>
