import { useCallback, useEffect, useState } from 'react'

/** How often the statistics are read while the page that shows them is open and the window is visible. */
export const STATISTICS_REFRESH_MS = 5_000

/** The newest scan records read; the speed line and the time estimate use all of them. */
const RECORDS = 50

export interface ScanRecord {
    id: number
    photo_id: number
    file_path: string | null
    status: string
    scan_ms: number | null
    tag_ms: number | null
    timestamp: number
}

export interface ScanTotals {
    total_scans: number
    face_scans: number
    total_processing_time: number
    total_faces: number
    last_hour_scans: number
}

/**
 * The library's scan statistics, newest record first. Read only while the page is open, never once per scanned photo:
 * the query runs on the thread that serves the window.
 */
export function useScanStatistics() {
    const [history, setHistory] = useState<ScanRecord[]>([])
    const [stats, setStats] = useState<ScanTotals | null>(null)

    const reload = useCallback(async () => {
        try {
            // @ts-ignore
            const answer = await window.ipcRenderer.invoke('db:getMetricsHistory', RECORDS)
            if (answer.success && answer.history) {
                setHistory(answer.history)
                setStats(answer.stats)
            }
        } catch (error) {
            console.error('Failed to load history', error) // what was read before stays on the page
        }
    }, [])

    useEffect(() => {
        void reload()
        const interval = setInterval(() => { if (!document.hidden) void reload() }, STATISTICS_REFRESH_MS)
        return () => clearInterval(interval)
    }, [reload])

    return { history, stats, reload }
}
