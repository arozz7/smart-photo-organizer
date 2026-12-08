import { useState, useEffect, useCallback } from 'react'

interface UseBackgroundFacesOptions {
    enabled: boolean
}

export interface NoiseCandidate {
    faceId: number;
    photoCount: number;
    clusterSize: number;
    nearestPersonDistance: number;
    nearestPersonName: string | null;
    box: { x: number; y: number; width: number; height: number };
    photo_id: number;
    file_path: string;
    preview_cache_path: string | null;
    photo_width: number;
    photo_height: number;
}

/**
 * The faces the background check marks as "likely background": unnamed faces that appear in few photos and sit far from every named person.
 * The check calls the Python engine and takes a while, so it runs only while `enabled` (the Single faces view is open).
 */
export function useBackgroundFaces({ enabled }: UseBackgroundFacesOptions) {
    const [allCandidates, setAllCandidates] = useState<NoiseCandidate[]>([])
    const [loading, setLoading] = useState(false)
    const [checked, setChecked] = useState(false)

    const reload = useCallback(async () => {
        setLoading(true)
        try {
            const result = await window.ipcRenderer.invoke('db:detectBackgroundFaces', {})
            if (result.success) setAllCandidates(result.candidates || [])
        } catch (e) {
            console.error(e)
        } finally {
            setLoading(false)
            setChecked(true)
        }
    }, [])

    useEffect(() => {
        if (enabled) void reload()
    }, [enabled, reload])

    /** Forget faces that were ignored or named elsewhere, so they leave the list without another check. */
    const dropCandidates = useCallback((ids: number[]) => {
        const gone = new Set(ids)
        setAllCandidates(prev => prev.filter(candidate => !gone.has(candidate.faceId)))
    }, [])

    return { candidates: allCandidates, loading, checked, dropCandidates, reload }
}
