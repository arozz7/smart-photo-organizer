/**
 * Looks after the scan queue's current run on every page: tops it up with unscanned photos, and counts how many it has
 * processed, which the Queues page shows as progress.
 */
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { useAI } from './AIContext'
import { useUnscannedRefill } from '../hooks/useUnscannedRefill'

const QueueRunContext = createContext(0)

/** Photos processed since the current run of work began. */
export const useQueueRun = () => useContext(QueueRunContext)

/** Photos leave one at a time as they are processed; several at once with nothing left means the queue was cleared. */
function advance(run: { queued: number; done: number }, queued: number) {
    if (run.queued - queued === 1) return { queued, done: run.done + 1 }
    return { queued, done: queued === 0 ? 0 : run.done }
}

export function QueueRunProvider({ children }: { children: ReactNode }) {
    const { processingQueue } = useAI()
    const [run, setRun] = useState({ queued: 0, done: 0 })
    const queued = processingQueue.length
    // Adjusted while rendering (React's pattern for state that follows other state), so no render shows a stale count.
    if (queued !== run.queued) setRun(advance(run, queued))

    const endRun = useCallback(() => setRun(current => ({ ...current, done: 0 })), [])
    useUnscannedRefill(endRun)

    return <QueueRunContext.Provider value={run.done}>{children}</QueueRunContext.Provider>
}
