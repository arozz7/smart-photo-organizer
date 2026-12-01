import { useEffect, useState } from 'react'

const BACKGROUND: Record<string, string> = { off: 'Off', away: 'When you are away', always: 'In the background' }

/** When photos get descriptions and tags, in words; null until it is known. */
export function useDescriptionMode(): string | null {
    const [mode, setMode] = useState<string | null>(null)

    useEffect(() => {
        let cancelled = false
        const load = async () => {
            try {
                // @ts-ignore
                const settings = await window.ipcRenderer.invoke('ai:getSettings')
                // @ts-ignore
                const background = await window.ipcRenderer.invoke('backgroundai:getSettings', { job: 'captions' })
                if (cancelled || !settings) return
                if (!settings.vlmEnabled) setMode('Off')
                else if (settings.captionTiming === 'scan') setMode('With each scan')
                else if (background?.success) setMode(BACKGROUND[background.settings.mode] ?? null)
            } catch (error) {
                console.error('Failed to read when photos are described', error) // the row stays out
            }
        }
        void load()
        return () => { cancelled = true }
    }, [])

    return mode
}
