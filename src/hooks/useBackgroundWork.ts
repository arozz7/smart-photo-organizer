import { useEffect, useRef, useState } from 'react'
import type { JobStatus } from '../../electron/core/services/backgroundWork/jobStatus'

/**
 * What the background jobs are doing, asked every `intervalMs` while the component is on screen (and `enabled`). The answer
 * is cheap on the main process (counts are cached there), but nothing asks while nobody looks. An unchanged answer causes
 * no re-render, and a failed request keeps the last answer.
 */
export function useBackgroundWork(intervalMs: number, enabled = true): JobStatus[] {
    const [jobs, setJobs] = useState<JobStatus[]>([])
    const lastAnswer = useRef('[]')

    useEffect(() => {
        if (!enabled) return
        let cancelled = false
        const ask = async () => {
            try {
                const next: unknown = await window.ipcRenderer.invoke('background:getWork')
                if (!Array.isArray(next)) return
                const text = JSON.stringify(next)
                if (cancelled || text === lastAnswer.current) return
                lastAnswer.current = text
                setJobs(next as JobStatus[])
            } catch {
                // Keep the last answer; the next request tries again.
            }
        }
        void ask()
        const timer = setInterval(ask, intervalMs)
        return () => {
            cancelled = true
            clearInterval(timer)
        }
    }, [intervalMs, enabled])

    return jobs
}
