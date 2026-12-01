import { useCallback, useEffect, useState } from 'react'
import type { RunMode } from './useFaceVisibility'

export interface BackgroundAiSettings {
    mode: RunMode
    awayMinutes: number
}

interface Response {
    success: boolean
    settings?: BackgroundAiSettings
    error?: string
}

export type BackgroundJob = 'captions' | 'faceCheck'

/** One background job's saved "when may it run" choice, and changing it (`backgroundai:*`). */
export function useBackgroundAi(job: BackgroundJob) {
    const [settings, setSettings] = useState<BackgroundAiSettings | null>(null)
    const [message, setMessage] = useState<string | null>(null)

    const call = useCallback(async (channel: string, change: object = {}) => {
        try {
            // @ts-ignore
            const response: Response = await window.ipcRenderer.invoke(channel, { job, ...change })
            if (response.settings) setSettings(response.settings)
            setMessage(response.success ? null : response.error ?? 'The setting could not be saved')
        } catch (error) {
            setMessage(error instanceof Error ? error.message : String(error))
        }
    }, [job])

    useEffect(() => { void call('backgroundai:getSettings') }, [call])

    const setMode = useCallback((mode: RunMode) => { void call('backgroundai:setMode', { mode }) }, [call])
    const setAwayMinutes = useCallback((minutes: number) => { void call('backgroundai:setAwayMinutes', { minutes }) }, [call])

    return { settings, message, setMode, setAwayMinutes }
}
