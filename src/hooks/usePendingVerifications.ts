import { useCallback, useEffect, useState } from 'react'

const REFRESH_MS = 5000

/**
 * How many faces are waiting for the background face check, read while `active` (`face:getVerificationStatus`). Faces it
 * already answered for, or gave up on, are not counted.
 */
export function usePendingVerifications(active: boolean) {
    const [pending, setPending] = useState(0)

    const refresh = useCallback(async () => {
        try {
            // @ts-ignore
            const result: { success: boolean; pending?: number } = await window.ipcRenderer.invoke('face:getVerificationStatus')
            if (result?.success && typeof result.pending === 'number') setPending(result.pending)
        } catch (error) {
            console.error('Failed to load pending verifications:', error)
        }
    }, [])

    useEffect(() => {
        if (!active) return
        void refresh()
        const interval = setInterval(() => { void refresh() }, REFRESH_MS)
        return () => clearInterval(interval)
    }, [active, refresh])

    return { pending, refresh }
}
