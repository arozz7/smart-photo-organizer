import { useCallback, useEffect, useRef, useState } from 'react'

/** How often the page asks how far the clean-up is. */
export const POLL_MS = 1000

export type CleanupSource = 'user' | 'background_verification'
type SourceKey = 'user' | 'background'

export interface CleanupCounts { user: number; background: number }

export interface CleanupStatus {
    state: 'idle' | 'backing-up' | 'removing' | 'done' | 'stopped' | 'error'
    total: number
    removed: number
    refused: number
    error?: string
}

interface Answer { success: boolean; error?: string; counts?: CleanupCounts; status?: CleanupStatus }

async function call(channel: string, payload?: unknown): Promise<Answer> {
    try {
        return (await window.ipcRenderer.invoke(channel, payload)) as Answer
    } catch (error) {
        return { success: false, error: error instanceof Error ? error.message : String(error) }
    }
}

const isRunning = (status: CleanupStatus | null) => status?.state === 'backing-up' || status?.state === 'removing'

/** The one-off clean-up of ignored faces: counts per source, which sources are ticked, and the progress of a run (the main process does the work). */
export function useIgnoredFaceCleanup() {
    const [counts, setCounts] = useState<CleanupCounts | null>(null)
    const [chosen, setChosen] = useState<Record<SourceKey, boolean>>({ user: true, background: true })
    const [status, setStatus] = useState<CleanupStatus | null>(null)
    const [error, setError] = useState<string | null>(null)
    const wasRunning = useRef(false)

    const refreshCounts = useCallback(async () => {
        const answer = await call('cleanup:preview')
        if (answer.success && answer.counts) setCounts(answer.counts)
    }, [])

    const refreshStatus = useCallback(async () => {
        const answer = await call('cleanup:status')
        if (answer.success && answer.status) setStatus(answer.status)
    }, [])

    useEffect(() => { void refreshCounts(); void refreshStatus() }, [refreshCounts, refreshStatus])

    const running = isRunning(status)

    useEffect(() => {
        if (!running) return
        const timer = setInterval(() => { void refreshStatus() }, POLL_MS)
        return () => clearInterval(timer)
    }, [running, refreshStatus])

    // When a run ends, the counts change
    useEffect(() => {
        if (wasRunning.current && !running) void refreshCounts()
        wasRunning.current = running
    }, [running, refreshCounts])

    const toggle = useCallback((source: SourceKey) => setChosen(prev => ({ ...prev, [source]: !prev[source] })), [])

    const chosenTotal = (chosen.user ? counts?.user ?? 0 : 0) + (chosen.background ? counts?.background ?? 0 : 0)

    const start = useCallback(async () => {
        const sources: CleanupSource[] = [...(chosen.user ? ['user' as const] : []), ...(chosen.background ? ['background_verification' as const] : [])]
        if (sources.length === 0) return
        setError(null)
        const answer = await call('cleanup:start', { sources })
        if (!answer.success) {
            setError(answer.error ?? 'Could not start the clean-up')
            return
        }
        await refreshStatus()
    }, [chosen, refreshStatus])

    const stop = useCallback(async () => { await call('cleanup:stop') }, [])

    return { counts, chosen, chosenTotal, toggle, status, running, error, start, stop }
}
