import { useEffect, useState } from 'react'
import { useAI } from '../context/AIContext'
import { askUnscanned } from './unscannedPhotos'

/**
 * Tops the scan queue up with the next unscanned photos whenever it runs empty, if the user's switch is on (the main
 * process hands out nothing while it is off). It never starts or resumes the queue: Pause works as it did.
 * `onNothingMore` is called when the queue is empty and there is nothing to add to it.
 */
export function useUnscannedRefill(onNothingMore: () => void) {
    const { processingQueue, addToQueue } = useAI()
    const empty = processingQueue.length === 0
    const [nothingSaved, setNothingSaved] = useState(false)
    const [hadWork, setHadWork] = useState(false)

    // The queue also looks empty before the saved one is loaded; filling it then would be overwritten.
    useEffect(() => {
        // @ts-ignore
        void window.ipcRenderer.invoke('settings:getAIQueue').then((saved: unknown) => {
            setNothingSaved(!Array.isArray(saved) || saved.length === 0)
        })
    }, [])

    useEffect(() => {
        if (!empty) setHadWork(true)
    }, [empty])

    const mayFill = empty && (nothingSaved || hadWork)
    useEffect(() => {
        if (!mayFill) return
        void askUnscanned('nextBatch', { queuedIds: [] }).then(answer => {
            if (!answer.success) return
            if (answer.photos && answer.photos.length > 0) addToQueue(answer.photos)
            else onNothingMore()
        })
    }, [mayFill, addToQueue, onNothingMore])
}
