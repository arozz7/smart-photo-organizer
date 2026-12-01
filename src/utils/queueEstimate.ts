/** How long the scan queue still needs, worked out from what has been scanned. */

/** A longer gap between two scans is a break (paused, closed, idle), not the time a photo takes. */
const BREAK_MS = 120_000
const MIN_GAPS = 3

/** Typical seconds from one scanned photo to the next. Records newest first; null until there are enough. */
export function secondsPerPhoto(records: { timestamp: number }[]): number | null {
    const gaps = records.slice(1)
        .map((older, index) => records[index].timestamp - older.timestamp)
        .filter(gap => gap > 0 && gap < BREAK_MS)
        .sort((a, b) => a - b)
    if (gaps.length < MIN_GAPS) return null
    const middle = Math.floor(gaps.length / 2)
    const median = gaps.length % 2 === 1 ? gaps[middle] : (gaps[middle - 1] + gaps[middle]) / 2
    return median / 1000
}

export function secondsLeft(
    photos: number,
    plan: { perPhoto: number; batchSize: number; cooldownSeconds: number },
): number {
    const breaks = plan.batchSize > 0 && photos > 0 ? Math.floor((photos - 1) / plan.batchSize) : 0
    return photos * plan.perPhoto + breaks * plan.cooldownSeconds
}

export function formatDuration(seconds: number): string {
    const minutes = Math.round(seconds / 60)
    if (seconds < 60) return 'less than a minute'
    if (minutes < 60) return `${minutes} min`
    const hours = Math.floor(minutes / 60)
    if (hours < 24) return minutes % 60 === 0 ? `${hours} h` : `${hours} h ${minutes % 60} min`
    return `${Math.floor(hours / 24)} d ${hours % 24} h`
}
