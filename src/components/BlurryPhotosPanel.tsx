import { useState, useEffect, useCallback } from 'react'

type GroupBy = 'folder' | 'location' | 'none'

interface BlurryPhoto {
    id: number
    file_path: string
    blur_score: number
    date_taken: string | null
    metadata_json: string | null
    folder: string
}

interface GroupedPhotos {
    label: string
    photos: BlurryPhoto[]
}

const PAGE_SIZE = 100
const DEFAULT_THRESHOLD = 50

function getLocation(metadataJson: string | null): string {
    if (!metadataJson) return 'No GPS'
    try {
        const m = JSON.parse(metadataJson)
        if (m.GPSLatitude !== undefined && m.GPSLongitude !== undefined) {
            return `${Number(m.GPSLatitude).toFixed(2)}, ${Number(m.GPSLongitude).toFixed(2)}`
        }
    } catch { /* ignore */ }
    return 'No GPS'
}

function groupPhotos(photos: BlurryPhoto[], groupBy: GroupBy): GroupedPhotos[] {
    if (groupBy === 'none') {
        return [{ label: 'All Blurry Photos', photos }]
    }
    const map = new Map<string, BlurryPhoto[]>()
    for (const p of photos) {
        const key = groupBy === 'folder' ? p.folder : getLocation(p.metadata_json)
        if (!map.has(key)) map.set(key, [])
        map.get(key)!.push(p)
    }
    return Array.from(map.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([label, ps]) => ({ label, photos: ps }))
}

function exportCsv(photos: BlurryPhoto[]) {
    const header = ['File Path', 'Folder', 'Blur Score', 'Date Taken', 'Location']
    const rows = photos.map(p => [
        `"${p.file_path.replace(/"/g, '""')}"`,
        `"${p.folder.replace(/"/g, '""')}"`,
        p.blur_score.toFixed(2),
        p.date_taken ?? '',
        getLocation(p.metadata_json),
    ])
    const csv = [header, ...rows].map(r => r.join(',')).join('\r\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `blurry-photos-threshold-${Date.now()}.csv`
    a.click()
    URL.revokeObjectURL(url)
}

export default function BlurryPhotosPanel() {
    const [threshold, setThreshold] = useState(DEFAULT_THRESHOLD)
    const [groupBy, setGroupBy] = useState<GroupBy>('folder')
    const [photos, setPhotos] = useState<BlurryPhoto[]>([])
    const [total, setTotal] = useState(0)
    const [offset, setOffset] = useState(0)
    const [loading, setLoading] = useState(false)
    const [hasMore, setHasMore] = useState(false)

    const load = useCallback(async (newOffset = 0, append = false) => {
        setLoading(true)
        try {
            // @ts-ignore
            const res = await window.ipcRenderer.invoke('photo:getBlurryPhotos', {
                threshold,
                groupBy,
                limit: PAGE_SIZE,
                offset: newOffset,
            })
            if (res.success) {
                setTotal(res.total)
                setPhotos(prev => append ? [...prev, ...res.photos] : res.photos)
                setHasMore(newOffset + PAGE_SIZE < res.total)
                setOffset(newOffset)
            }
        } catch (e) {
            console.error('[BlurryPhotosPanel] load failed:', e)
        } finally {
            setLoading(false)
        }
    }, [threshold, groupBy])

    useEffect(() => {
        load(0)
    }, [load])

    const handleLoadMore = useCallback(() => {
        load(offset + PAGE_SIZE, true)
    }, [load, offset])

    const grouped = groupPhotos(photos, groupBy)

    return (
        <div className="h-full flex flex-col p-6 gap-4">
            {/* Header */}
            <div>
                <h2 className="text-xl font-semibold text-text-primary">Blurry Photo Export</h2>
                <p className="text-sm text-text-secondary mt-1">
                    Find photos below a sharpness threshold and export the list as CSV.
                </p>
            </div>

            {/* Controls */}
            <div className="flex flex-wrap items-end gap-6 bg-surface-1/60 rounded-lg p-4 border border-border">
                {/* Threshold */}
                <div className="flex flex-col gap-1 min-w-[200px]">
                    <label className="text-xs text-text-secondary font-medium">
                        Blur threshold: <span className="text-text-primary font-semibold">{threshold}</span>
                        <span className="text-text-tertiary ml-1">(lower = blurrier)</span>
                    </label>
                    <input
                        type="range"
                        min={1}
                        max={500}
                        step={1}
                        value={threshold}
                        onChange={e => setThreshold(Number(e.target.value))}
                        className="w-full accent-accent"
                        aria-label="Blur threshold"
                    />
                    <div className="flex justify-between text-xs text-text-tertiary">
                        <span>1 (very blurry)</span>
                        <span>500 (sharp)</span>
                    </div>
                </div>

                {/* Group by */}
                <div className="flex flex-col gap-1">
                    <label className="text-xs text-text-secondary font-medium">Group by</label>
                    <div className="flex rounded-md overflow-hidden border border-border-strong">
                        {(['folder', 'location', 'none'] as GroupBy[]).map(g => (
                            <button
                                key={g}
                                onClick={() => setGroupBy(g)}
                                className={`px-3 py-1.5 text-xs capitalize transition-colors ${
                                    groupBy === g
                                        ? 'bg-accent text-accent-contrast'
                                        : 'bg-surface-2 text-text-secondary hover:bg-surface-3'
                                }`}
                            >
                                {g}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Stats + Export */}
                <div className="flex items-center gap-3 ml-auto">
                    <div className="text-sm text-text-secondary">
                        <span className="font-semibold text-text-primary">{total.toLocaleString()}</span>
                        {' '}blurry photo{total !== 1 ? 's' : ''}
                    </div>
                    <button
                        onClick={() => exportCsv(photos)}
                        disabled={photos.length === 0}
                        className="px-4 py-1.5 rounded-md text-sm font-medium bg-accent hover:bg-accent-hover disabled:opacity-40 disabled:cursor-not-allowed text-accent-contrast transition-colors"
                    >
                        Export CSV ({photos.length.toLocaleString()})
                    </button>
                </div>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto space-y-4">
                {loading && photos.length === 0 && (
                    <div className="text-center text-text-secondary py-12">Loading...</div>
                )}
                {!loading && photos.length === 0 && (
                    <div className="text-center text-text-secondary py-12">
                        No photos below threshold {threshold}.
                    </div>
                )}
                {grouped.map(group => (
                    <div key={group.label}>
                        {groupBy !== 'none' && (
                            <div className="text-xs font-semibold text-text-secondary uppercase tracking-wider mb-1 px-1 flex items-center gap-2">
                                <span className="truncate max-w-lg" title={group.label}>{group.label}</span>
                                <span className="text-text-tertiary font-normal normal-case tracking-normal">
                                    ({group.photos.length})
                                </span>
                            </div>
                        )}
                        <div className="bg-surface-1/40 rounded-lg border border-border overflow-hidden">
                            <table className="w-full text-sm">
                                <thead className="bg-surface-2/50 text-text-secondary text-xs">
                                    <tr>
                                        <th className="text-left px-3 py-2 font-medium">File</th>
                                        <th className="text-left px-3 py-2 font-medium w-24">Score</th>
                                        <th className="text-left px-3 py-2 font-medium w-36">Date</th>
                                        {groupBy !== 'folder' && (
                                            <th className="text-left px-3 py-2 font-medium">Folder</th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border/50">
                                    {group.photos.map(p => (
                                        <tr key={p.id} className="hover:bg-surface-3/30 transition-colors">
                                            <td className="px-3 py-1.5 text-text-primary font-mono text-xs truncate max-w-xs" title={p.file_path}>
                                                {p.file_path.split(/[\\/]/).pop()}
                                            </td>
                                            <td className="px-3 py-1.5 tabular-nums">
                                                <span className={`font-semibold ${
                                                    p.blur_score < 10 ? 'text-danger'
                                                    : p.blur_score < 25 ? 'text-warning'
                                                    : 'text-warning'
                                                }`}>
                                                    {p.blur_score.toFixed(1)}
                                                </span>
                                            </td>
                                            <td className="px-3 py-1.5 text-text-secondary text-xs">
                                                {p.date_taken ? p.date_taken.slice(0, 10) : '—'}
                                            </td>
                                            {groupBy !== 'folder' && (
                                                <td className="px-3 py-1.5 text-text-tertiary text-xs truncate max-w-xs" title={p.folder}>
                                                    {p.folder.split(/[\\/]/).slice(-2).join('/')}
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                ))}

                {hasMore && (
                    <div className="text-center py-2">
                        <button
                            onClick={handleLoadMore}
                            disabled={loading}
                            className="px-4 py-1.5 text-sm text-text-secondary hover:text-text-primary bg-surface-2 hover:bg-surface-3 rounded-md transition-colors disabled:opacity-40"
                        >
                            {loading ? 'Loading…' : `Load more (${total - photos.length} remaining)`}
                        </button>
                    </div>
                )}
            </div>
        </div>
    )
}
