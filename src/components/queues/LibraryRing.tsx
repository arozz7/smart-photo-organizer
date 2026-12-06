import type { ReactNode } from 'react'
import { AnimatedNumber } from './AnimatedNumber'

/** A circle with a circumference of 100, so a part's length is its percentage. */
const RADIUS = 15.915
/** Surface left between two drawn parts. */
const GAP = 0.8

interface LibraryRingProps {
    scanned: number
    waiting: number
    failed: number
    /** Never scanned, and the file is known to be missing. */
    missing: number
}

/** How much of the library has been scanned. The ring's grey remainder is what has not. */
export function LibraryRing({ scanned, waiting, failed, missing }: LibraryRingProps) {
    const total = scanned + waiting + failed + missing
    if (total === 0) return null
    const share = (count: number) => (count / total) * 100
    const arc = (count: number, from: number, color: string) => count > 0 && (
        <circle
            cx="18" cy="18" r={RADIUS} fill="none" strokeWidth="4" stroke="currentColor" className={color}
            // A part too small to see still gets a sliver.
            strokeDasharray={`${Math.max(share(count) - GAP, 0.5)} 100`}
            strokeDashoffset={-from}
        />
    )

    return (
        <div className="flex items-center gap-4">
            <svg role="img" aria-label={`${scanned.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} photos scanned`} viewBox="0 0 36 36" className="w-20 h-20 shrink-0 -rotate-90">
                <circle cx="18" cy="18" r={RADIUS} fill="none" strokeWidth="4" stroke="currentColor" className="text-text-tertiary" />
                {arc(scanned, 0, 'text-info')}
                {arc(failed, share(scanned), 'text-danger')}
            </svg>
            <ul className="flex-1 space-y-1 text-sm">
                <Part mark={<span className="w-2 h-2 rounded-full bg-info" />} name="Scanned" count={scanned} />
                <Part mark={<span className="w-2 h-2 rounded-full bg-surface-3" />} name="Waiting" count={waiting} rolling />
                <Part mark={<span className="text-danger text-xs">✗</span>} name="Failed" count={failed} />
                {missing > 0 && <Part mark={<span className="text-warning text-xs">!</span>} name="File not found" count={missing} />}
            </ul>
        </div>
    )
}

function Part({ mark, name, count, rolling }: { mark: ReactNode; name: string; count: number; rolling?: boolean }) {
    return (
        <li className="flex items-center gap-2">
            <span className="w-3 flex justify-center" aria-hidden="true">{mark}</span>
            <span className="text-text-secondary">{name}</span>
            <span className="ml-auto text-text-primary tabular-nums">
                {rolling ? <AnimatedNumber value={count} /> : count.toLocaleString('en-US')}
            </span>
        </li>
    )
}
