import type { ScanRecord, ScanTotals } from '../../hooks/useScanStatistics'
import { fileNameOf } from '../../utils/fileNameOf'

const SHOWN = 5

interface ActivityCardProps {
    history: ScanRecord[]
    stats: ScanTotals | null
    reload: () => void
}

/** What was scanned lately. */
export function ActivityCard({ history, stats, reload }: ActivityCardProps) {
    const last = history[0]

    return (
        <div className="bg-surface-1 p-6 rounded-lg border border-border space-y-4">
            <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium text-text-primary">Activity</h3>
                <button onClick={reload} className="text-xs text-accent px-2 py-1">
                    Refresh
                </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="bg-surface-0/30 p-3 rounded">
                    <div className="text-text-secondary text-xs">Scanned in the last hour</div>
                    <div className="text-text-primary font-medium tabular-nums">{(stats?.last_hour_scans ?? 0).toLocaleString('en-US')}</div>
                </div>
                <div className="bg-surface-0/30 p-3 rounded min-w-0">
                    <div className="text-text-secondary text-xs">Last scanned</div>
                    <div className="text-text-primary font-medium truncate" title={last?.file_path ?? undefined}>
                        {last ? fileNameOf(last) : 'None'}
                    </div>
                    <div className="text-xs text-text-tertiary">{last ? new Date(last.timestamp).toLocaleString() : '-'}</div>
                </div>
            </div>

            <div className="space-y-1 pt-2 border-t border-border/30">
                <div className="text-xs text-text-tertiary font-medium">Recent items</div>
                {history.slice(0, SHOWN).map(item => (
                    <div key={item.id} className="flex justify-between items-center gap-3 text-xs text-text-secondary">
                        <div className="truncate">
                            {item.status === 'success'
                                ? <span className="text-success mr-1" aria-label="Scanned">✓</span>
                                : <span className="text-danger mr-1" aria-label="Failed">✗</span>}
                            {fileNameOf(item)}
                        </div>
                        <div className="tabular-nums shrink-0">
                            {item.status === 'success' ? `${(((item.scan_ms ?? 0) + (item.tag_ms ?? 0)) / 1000).toFixed(1)}s` : 'failed'}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    )
}
