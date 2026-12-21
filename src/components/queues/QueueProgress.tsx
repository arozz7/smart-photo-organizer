import { useAI } from '../../context/AIContext'
import { useQueueRun } from '../../context/QueueRunContext'
import { formatDuration, secondsLeft } from '../../utils/queueEstimate'
import { ProgressBar } from './ProgressBar'

interface QueueProgressProps {
    /** Whether unscanned photos are being added to the queue as it empties. */
    adding: boolean
    /** Photos in the library still waiting to be scanned. */
    waiting: number
    perPhoto: number | null
}

/** How far the current work has got, and about how long the rest takes. */
export function QueueProgress({ adding, waiting, perPhoto }: QueueProgressProps) {
    const { processingQueue, queueConfig, isPaused } = useAI()
    const done = useQueueRun()
    const queued = processingQueue.length
    if (queued === 0) return null

    // Queued unscanned photos are still among the waiting ones, so the two are not added together.
    const left = adding ? Math.max(queued, waiting) : queued
    const total = done + left

    const time = perPhoto === null
        ? 'Time left is shown after a few photos'
        : `About ${formatDuration(secondsLeft(left, { perPhoto, ...queueConfig }))} ${isPaused ? 'once resumed' : 'left'}`

    return (
        <div className="space-y-1">
            <ProgressBar label="Queue progress" done={done} total={total} />
            <div className="flex justify-between gap-4 text-xs text-text-secondary tabular-nums">
                <span>{done.toLocaleString('en-US')} processed, {left.toLocaleString('en-US')} left</span>
                <span>{time}</span>
            </div>
        </div>
    )
}
