import { useCallback, useEffect, useState } from 'react'
import { useAI } from '../context/AIContext'
import { askUnscanned, type UnscannedStatus } from './unscannedPhotos'

const REFRESH_MS = 10_000

/** The unscanned photo numbers, read while the page is open, and the switch that works through them. */
export function useUnscannedScan() {
    const { processingQueue, addToQueue, setIsPaused } = useAI()
    const [status, setStatus] = useState<UnscannedStatus | null>(null)
    const [message, setMessage] = useState<string | null>(null)

    const apply = useCallback((answer: Awaited<ReturnType<typeof askUnscanned>>) => {
        if (answer.success && answer.status) setStatus(answer.status)
        setMessage(answer.success ? null : answer.error ?? 'Could not read the unscanned photos')
    }, [])

    useEffect(() => {
        const refresh = () => { void askUnscanned('getStatus').then(apply) }
        refresh()
        const interval = setInterval(refresh, REFRESH_MS)
        return () => clearInterval(interval)
    }, [apply])

    /** Turning it on starts the work, like scanning a folder does. Turning it off leaves the queue as it is. */
    const setEnabled = useCallback(async (enabled: boolean) => {
        const answer = await askUnscanned('setEnabled', { enabled })
        apply(answer)
        if (!answer.success || !enabled) return
        if (processingQueue.length > 0) {
            setIsPaused(false)
            return
        }
        const next = await askUnscanned('nextBatch', { queuedIds: [] })
        if (next.success && next.photos && next.photos.length > 0) addToQueue(next.photos, true)
        apply(await askUnscanned('getStatus')) // it now knows which files could not be reached
    }, [processingQueue.length, addToQueue, setIsPaused, apply])

    return { status, message, setEnabled }
}
