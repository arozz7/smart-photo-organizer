/** The repair of faces described by a model the app no longer uses (`faceRepair:*`). */
import { useCallback, useEffect, useState } from 'react'
import type { FaceRepairStatus } from '../../electron/core/services/FaceRepairService'

const LOOK_EVERY_MS = 2_000

export function useFaceRepair() {
    const [status, setStatus] = useState<FaceRepairStatus | null>(null)
    const [busy, setBusy] = useState(false)

    const refresh = useCallback(async () => {
        try {
            // @ts-ignore
            setStatus(await window.ipcRenderer.invoke('faceRepair:getStatus'))
        } catch (error) {
            console.error('The repair status could not be read', error)
        }
    }, [])

    useEffect(() => {
        refresh()
        const timer = setInterval(refresh, LOOK_EVERY_MS)
        return () => clearInterval(timer)
    }, [refresh])

    const ask = useCallback(async (request: 'start' | 'pause') => {
        setBusy(true)
        try {
            // A refused start is reported in the status that follows.
            // @ts-ignore
            await window.ipcRenderer.invoke(`faceRepair:${request}`)
        } catch (error) {
            console.error('The repair request failed', error)
        } finally {
            setBusy(false)
            await refresh()
        }
    }, [refresh])

    return { status, busy, start: () => ask('start'), pause: () => ask('pause') }
}
