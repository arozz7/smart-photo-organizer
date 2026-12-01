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
        <div className="bg-gray-800 p-6 rounded-lg border border-gray-700 space-y-4">
            <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium text-white">Activity</h3>
                <button onClick={reload} className="text-xs text-indigo-400 hover:text-indigo-300 px-2 py-1">
                    Refresh
                </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="bg-gray-900/30 p-3 rounded">
                    <div className="text-gray-400 text-xs">Scanned in the last hour</div>
                    <div className="text-white font-medium tabular-nums">{(stats?.last_hour_scans ?? 0).toLocaleString('en-US')}</div>
                </div>
                <div className="bg-gray-900/30 p-3 rounded min-w-0">
                    <div className="text-gray-400 text-xs">Last scanned</div>
                    <div className="text-white font-medium truncate" title={last?.file_path ?? undefined}>
                        {last ? fileNameOf(last) : 'None'}
                    </div>
                    <div className="text-xs text-gray-500">{last ? new Date(last.timestamp).toLocaleString() : '-'}</div>
                </div>
            </div>

            <div className="space-y-1 pt-2 border-t border-gray-700/30">
                <div className="text-xs text-gray-500 font-medium">Recent items</div>
                {history.slice(0, SHOWN).map(item => (
                    <div key={item.id} className="flex justify-between items-center gap-3 text-xs text-gray-400">
                        <div className="truncate">
                            {item.status === 'success'
                                ? <span className="text-green-500 mr-1" aria-label="Scanned">✓</span>
                                : <span className="text-red-500 mr-1" aria-label="Failed">✗</span>}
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
