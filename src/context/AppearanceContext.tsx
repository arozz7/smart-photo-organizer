import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { APPEARANCE_CHOICES, resolveTheme, type Appearance } from '../../electron/core/services/appearance'

interface AppearanceValue {
    appearance: Appearance
    setAppearance: (choice: Appearance) => Promise<void>
}

const AppearanceContext = createContext<AppearanceValue>({ appearance: 'graphite', setAppearance: async () => undefined })

const DARK_QUERY = '(prefers-color-scheme: dark)'

/** Keeps the saved look (Graphite, Sand or the system's) and shows it by setting `data-theme` on the page root. */
export function AppearanceProvider({ children }: { children: ReactNode }) {
    const [appearance, setAppearanceState] = useState<Appearance>('graphite')
    const [systemIsDark, setSystemIsDark] = useState(true)

    useEffect(() => {
        let cancelled = false
        void (async () => {
            try {
                const answer = await window.ipcRenderer.invoke('appearance:get') as { success?: boolean; appearance?: Appearance }
                if (!cancelled && answer.success && answer.appearance && APPEARANCE_CHOICES.includes(answer.appearance)) setAppearanceState(answer.appearance)
            } catch {
                // Keep Graphite, the default.
            }
        })()
        return () => { cancelled = true }
    }, [])

    useEffect(() => {
        const query = window.matchMedia(DARK_QUERY)
        const update = () => setSystemIsDark(query.matches)
        update()
        query.addEventListener('change', update)
        return () => query.removeEventListener('change', update)
    }, [])

    useEffect(() => {
        document.documentElement.dataset.theme = resolveTheme(appearance, systemIsDark)
    }, [appearance, systemIsDark])

    const setAppearance = useCallback(async (choice: Appearance) => {
        try {
            const answer = await window.ipcRenderer.invoke('appearance:set', { appearance: choice }) as { success?: boolean }
            if (answer.success) setAppearanceState(choice)
        } catch {
            // The look stays as it was.
        }
    }, [])

    const value = useMemo(() => ({ appearance, setAppearance }), [appearance, setAppearance])
    return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>
}

export const useAppearance = () => useContext(AppearanceContext)
