/** The window's calls about photos that were never scanned (`unscanned:*`). */

export interface UnscannedStatus {
    enabled: boolean
    scanned: number
    waiting: number
    failed: number
    missing: number
    unreachable: number
}

export interface UnscannedPhoto {
    id: number
    file_path: string
}

interface Answer {
    success: boolean
    error?: string
    status?: UnscannedStatus
    photos?: UnscannedPhoto[]
    ids?: number[]
}

/** Never throws: a failed call comes back as an answer that says why. */
export async function askUnscanned(channel: 'getStatus' | 'setEnabled' | 'nextBatch' | 'among', payload?: object): Promise<Answer> {
    try {
        // @ts-ignore
        return await window.ipcRenderer.invoke(`unscanned:${channel}`, payload)
    } catch (error) {
        return { success: false, error: String(error) }
    }
}

/** Stops adding unscanned photos to the queue. */
export const stopScanningUnscanned = () => askUnscanned('setEnabled', { enabled: false })

/** Which of these photos were never scanned; empty if that cannot be asked. */
export async function neverScannedAmong(ids: number[]): Promise<Set<number>> {
    if (ids.length === 0) return new Set()
    const answer = await askUnscanned('among', { ids })
    return new Set(answer.success ? answer.ids : [])
}
