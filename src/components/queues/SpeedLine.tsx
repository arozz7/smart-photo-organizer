import type { ScanRecord } from '../../hooks/useScanStatistics'
import { fileNameOf } from '../../utils/fileNameOf'

const WIDTH = 300
const HEIGHT = 48
const PAD = 2

/** Seconds of face and tag analysis for each of the last scanned photos, oldest on the left. */
export function SpeedLine({ history }: { history: ScanRecord[] }) {
    const points = history
        .filter(record => record.status === 'success')
        .map(record => ({
            id: record.id,
            name: fileNameOf(record),
            seconds: ((record.scan_ms ?? 0) + (record.tag_ms ?? 0)) / 1000,
        }))
        .reverse()
    if (points.length < 2) {
        return <p className="text-xs text-text-tertiary">The speed line appears after two scanned photos.</p>
    }

    const fastest = Math.min(...points.map(p => p.seconds))
    const slowest = Math.max(...points.map(p => p.seconds))
    const step = WIDTH / (points.length - 1)
    // The scale starts at zero, so the height of the line is the time itself.
    const y = (seconds: number) => HEIGHT - PAD - (seconds / (slowest || 1)) * (HEIGHT - PAD * 2)
    const range = `from ${fastest.toFixed(1)} to ${slowest.toFixed(1)} seconds`

    return (
        <figure className="space-y-1">
            <figcaption className="flex justify-between text-xs text-text-secondary">
                <span>Analysis time per photo, last {points.length}</span>
                <span className="tabular-nums">{fastest.toFixed(1)} to {slowest.toFixed(1)} s</span>
            </figcaption>
            <svg
                role="img"
                aria-label={`Analysis time per photo, last ${points.length}: ${range}`}
                viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                preserveAspectRatio="none"
                className="w-full h-12 text-info"
            >
                <polyline
                    points={points.map((p, i) => `${(i * step).toFixed(1)},${y(p.seconds).toFixed(1)}`).join(' ')}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                />
                {points.map((p, i) => (
                    <rect key={p.id} x={i * step - step / 2} y={0} width={step} height={HEIGHT} className="fill-transparent hover:fill-white/10">
                        <title>{`${p.name}: ${p.seconds.toFixed(1)} s`}</title>
                    </rect>
                ))}
            </svg>
        </figure>
    )
}
