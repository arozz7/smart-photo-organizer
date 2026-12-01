import { useAI } from '../../context/AIContext'
import { useAlert } from '../../context/AlertContext'
import { stopScanningUnscanned } from '../../hooks/unscannedPhotos'

/** The queue's state, with Pause or Resume, Skip Wait and Clear. */
export function QueueStatusBar() {
    const { processingQueue, isPaused, setIsPaused, isCoolingDown, cooldownTimeLeft, skipCooldown, clearQueue } = useAI()
    const { showConfirm } = useAlert()

    return (
        <div className="bg-gray-900/50 rounded p-4 flex items-center justify-between">
            <div>
                <div className="text-sm text-gray-400">Status</div>
                <div className="text-lg font-medium flex items-center gap-2">
                    {isCoolingDown ? (
                        <span className="text-orange-400 flex items-center gap-2">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            Cooling Down ({cooldownTimeLeft}s)
                        </span>
                    ) : isPaused ? (
                        <span className="text-yellow-500 flex items-center gap-2">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" aria-hidden="true" viewBox="0 0 20 20" fill="currentColor">
                                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM7 8a1 1 0 012 0v4a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                            </svg>
                            Paused
                        </span>
                    ) : processingQueue.length > 0 ? (
                        <span className="text-green-400 flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-green-500 motion-safe:animate-pulse" aria-hidden="true"></span>
                            Running
                        </span>
                    ) : (
                        <span className="text-gray-500">Idle</span>
                    )}
                </div>
            </div>
            <div className="flex gap-2">
                {isCoolingDown && (
                    <button
                        onClick={skipCooldown}
                        className="px-3 py-1 bg-orange-900/50 text-orange-200 text-sm rounded hover:bg-orange-800/50 border border-orange-700/50"
                    >
                        Skip Wait
                    </button>
                )}
                <button
                    onClick={() => setIsPaused(!isPaused)}
                    className={`px-4 py-2 rounded font-medium transition-colors border ${isPaused
                        ? 'bg-green-600 hover:bg-green-500 text-white border-green-500'
                        : 'bg-yellow-600 hover:bg-yellow-500 text-white border-yellow-500'
                        }`}
                >
                    {isPaused ? 'Resume' : 'Pause'}
                </button>
                {processingQueue.length > 0 && (
                    <button
                        onClick={() => {
                            showConfirm({
                                title: 'Clear Queue?',
                                description: `This will remove all ${processingQueue.length} pending items from the processing queue, and stop adding unscanned photos.`,
                                confirmLabel: 'Clear All',
                                variant: 'danger',
                                onConfirm: () => {
                                    void stopScanningUnscanned() // first, so the emptied queue is not filled again
                                    clearQueue()
                                }
                            })
                        }}
                        className="px-4 py-2 rounded font-medium transition-colors border bg-red-900/50 hover:bg-red-800 text-red-100 border-red-700"
                    >
                        Clear
                    </button>
                )}
            </div>
        </div>
    )
}
