import { useSyncExternalStore } from 'react'

function subscribe(changed: () => void) {
    document.addEventListener('visibilitychange', changed)
    return () => document.removeEventListener('visibilitychange', changed)
}

/** Whether the window can be seen: nothing needs to move while it cannot. */
export const usePageVisible = () => useSyncExternalStore(subscribe, () => !document.hidden)
