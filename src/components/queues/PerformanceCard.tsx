import { useAI } from '../../context/AIContext'
import type { ScanRecord, ScanTotals } from '../../hooks/useScanStatistics'
import { SpeedLine } from './SpeedLine'
import { TimeSplitBar } from './TimeSplitBar'

const seconds = (ms: number) => `${(ms / 1000).toFixed(2)}s`

/** How fast scanning is: all-time figures from the library, and this session's last photo. */
export function PerformanceCard({ history, stats }: { history: ScanRecord[]; stats: ScanTotals | null }) {
    const { scanMetrics } = useAI()
    const scans = stats?.total_scans ?? 0

    return (
        <div className="bg-surface-1 p-6 rounded-lg border border-border space-y-4">
            <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium text-text-primary">Performance</h3>
                {scanMetrics && (
                    <span className="text-xs text-text-secondary">Last: {new Date(scanMetrics.lastUpdate).toLocaleTimeString()}</span>
                )}
            </div>

            {!stats || scans === 0 ? (
                <p className="text-sm text-text-tertiary">{stats ? 'Nothing has been scanned yet.' : 'Reading the scan record...'}</p>
            ) : (
                <>
                    <div className="grid grid-cols-2 gap-4">
                        <Figure
                            label="Average analysis time, all scans"
                            value={seconds(stats.total_processing_time / scans)}
                            note={scanMetrics ? `Last photo ${seconds(scanMetrics.total)} | Best this session ${seconds(scanMetrics.best)}` : undefined}
                        />
                        <Figure
                            label="Scans, all time"
                            value={scans.toLocaleString('en-US')}
                            note={stats.total_faces > 0 ? `${(stats.total_processing_time / stats.total_faces).toFixed(0)} ms per face found` : undefined}
                        />
                    </div>
                    <SpeedLine history={history} />
                    {scanMetrics
                        ? <TimeSplitBar load={scanMetrics.load} faces={scanMetrics.scan} tags={scanMetrics.tag} />
                        : <p className="text-xs text-text-tertiary">Where the time goes is shown after the first scan of this session.</p>}
                </>
            )}
        </div>
    )
}

function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
    return (
        <div className="bg-surface-0/50 p-3 rounded">
            <div className="text-xs text-text-secondary">{label}</div>
            <div className="text-xl font-bold text-text-primary tabular-nums">{value}</div>
            {note && <div className="text-xs text-text-tertiary mt-1">{note}</div>}
        </div>
    )
}
