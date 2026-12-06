import { Link } from 'react-router-dom';
import { useAI } from '../context/AIContext';
import { useScan } from '../context/ScanContext';
import { useScanProgress } from '../hooks/useScanProgress';
import { useBackgroundWork } from '../hooks/useBackgroundWork';
import { isWorking } from '../utils/jobWords';
import { describeScanProgress, scanPercent } from '../utils/scanProgress';

/** How often the bar asks which background jobs are working (the counts behind it are cached on the main process). */
const BACKGROUND_POLL_MS = 10_000;

export default function StatusBar() {
    const {
        calculatingBlur,
        blurProgress,
        isModelLoading,
        isCoolingDown,
        cooldownTimeLeft,
        processingQueue,
        isThrottled,
        isProcessing,
        isPaused,
        setIsPaused,
        recheckStatus
    } = useAI();
    const { scanning } = useScan();
    const { progress: scanProgress, elapsedMs } = useScanProgress(scanning);
    const workingJobs = useBackgroundWork(BACKGROUND_POLL_MS).filter(isWorking);

    // Show if ANY activity is happening
    const isActive = calculatingBlur || isModelLoading || isCoolingDown || processingQueue.length > 0 || scanning || recheckStatus.active || workingJobs.length > 0;

    if (!isActive) return null;

    return (
        <div
            role="status"
            aria-live="polite"
            aria-label="AI processing status"
            className="fixed bottom-0 left-0 right-0 bg-surface-0 border-t border-border px-4 py-1 text-xs flex items-center justify-between z-sticky shadow-up text-text-secondary h-8 select-none"
        >
            <div className="flex items-center gap-6">
                {scanning && (
                    <span className="flex items-center gap-2 text-success font-medium animate-pulse">
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                        Scanning Files{scanProgress ? ` (${scanPercent(scanProgress)}%) · ${describeScanProgress(scanProgress, elapsedMs)}` : ''}
                    </span>
                )}

                {calculatingBlur && (
                    <span className="flex items-center gap-2 text-success font-medium">
                        <span className="animate-pulse">●</span> Blur Scores: {blurProgress.current} / {blurProgress.total}
                    </span>
                )}

                {isModelLoading && (
                    <span className="flex items-center gap-2 text-info font-medium">
                        <span className="animate-spin">⟳</span> Loading Models
                    </span>
                )}

                {processingQueue.length > 0 && (
                    <>
                        {isPaused ? (
                            <span className="flex items-center gap-2 text-warning font-medium animate-pulse">
                                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" /></svg>
                                Paused ({processingQueue.length} pending)
                            </span>
                        ) : !isProcessing ? (
                            <span className="flex items-center gap-2 text-info font-medium">
                                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                Pending: {processingQueue.length}
                            </span>
                        ) : (
                            <span className="flex items-center gap-2 text-success font-medium">
                                <span className="animate-pulse">●</span> Processing ({processingQueue.length})
                            </span>
                        )}
                    </>
                )}

                {recheckStatus.active && (
                    <span className="flex items-center gap-2 text-success font-medium">
                        <span className="animate-spin h-3 w-3 border-b-2 border-success rounded-full" />
                        Re-checking Faces: {recheckStatus.offset} / {recheckStatus.total}
                    </span>
                )}

                {workingJobs.length > 0 && (
                    <Link to="/queues" className="flex items-center gap-2 text-success font-medium hover:underline" title="Open the Queues page">
                        <span className="animate-spin h-3 w-3 border-b-2 border-success rounded-full" aria-hidden="true" />
                        Background: {workingJobs.map(job => job.label).join(', ')}
                    </Link>
                )}

                {isCoolingDown && (
                    <span className="flex items-center gap-2 text-warning font-medium">
                        <span className="animate-pulse">●</span> Cooling: {cooldownTimeLeft}s
                    </span>
                )}
            </div>

            <div className="flex items-center gap-4">
                <button
                    onClick={() => setIsPaused(!isPaused)}
                    aria-label={isPaused ? 'Resume AI processing' : 'Pause AI processing'}
                    className={`px-3 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider flex items-center gap-2 border ${isPaused
                        ? 'bg-warning/10 text-warning border-warning/30 hover:bg-warning/20'
                        : 'bg-success/10 text-success border-success/30 hover:bg-success/20'
                        }`}
                >
                    {isPaused ? (
                        <>
                            <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
                            Resume
                        </>
                    ) : (
                        <>
                            <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" /></svg>
                            Pause AI
                        </>
                    )}
                </button>
                {isThrottled && (
                    <span className="flex items-center gap-1.5 text-warning font-medium" title="Background processing slowed down to keep UI responsive">
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                        </svg>
                        Performance Mode
                    </span>
                )}
            </div>
        </div>
    );
}
