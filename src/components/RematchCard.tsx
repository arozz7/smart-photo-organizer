/**
 * RematchCard
 *
 * Unassigned faces are matched against the people the user has named, again, because people named after a face was first
 * processed never got a look at it. Matches are assigned unconfirmed (reviewed on the person's page) and can be undone.
 * The match distance follows the scan Auto-Assign setting (Settings > AI Performance) unless a value is pinned here.
 * See docs/plans/review-queue-parking-plan.md, Phase 2.
 */

import { useRematch } from '../hooks/useRematch'

/** Choices for the match distance (the service accepts 0.4 to 0.8). */
const DISTANCES = [0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8]
const FOLLOW_AUTO_ASSIGN = 'auto'

/** The select sends 'auto' to follow the Auto-Assign setting, or a distance to pin. */
function toDistance(value: string): number | null {
    return value === FOLLOW_AUTO_ASSIGN ? null : Number(value)
}

export function RematchCard() {
    const { status, message, run, undo, setAuto, setDistance } = useRematch()
    const percent = status && status.total > 0 ? Math.min(100, Math.round((status.checked / status.total) * 100)) : 0

    return (
        <div className="bg-surface-1/50 rounded-lg p-4 border border-border">
            <div className="flex items-center justify-between gap-4 mb-3 flex-wrap">
                <div className="max-w-xl">
                    <h3 className="font-medium text-text-primary">Re-match Unassigned Faces</h3>
                    <p className="text-sm text-text-secondary">
                        Compares unassigned faces with the people you have named, including people named after the faces were scanned.
                        Matches are assigned <em>unconfirmed</em>: review them on the person's page (Unconfirmed filter), confirm or remove them, or undo them all here.
                        A face matches when it is within the distance below of a named person; smaller is stricter.
                    </p>
                </div>
                <div className="flex gap-2">
                    <button
                        onClick={() => void run()}
                        disabled={!status || status.running}
                        className="px-4 py-2 bg-accent hover:bg-accent-hover disabled:opacity-50 text-accent-contrast rounded-lg text-sm font-medium transition-colors whitespace-nowrap"
                    >
                        {status?.running ? 'Running...' : 'Run now'}
                    </button>
                    <button
                        onClick={() => void undo()}
                        disabled={!status || status.running || status.undoable === 0}
                        className="px-4 py-2 bg-surface-3 hover:bg-surface-3 disabled:opacity-50 text-text-primary rounded-lg text-sm font-medium transition-colors whitespace-nowrap"
                    >
                        Undo re-match{status && status.undoable > 0 ? ` (${status.undoable.toLocaleString()})` : ''}
                    </button>
                </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-text-secondary mb-2">
                Match distance
                <select
                    value={!status || status.followsAutoAssign ? FOLLOW_AUTO_ASSIGN : status.threshold}
                    disabled={!status || status.running}
                    onChange={event => void setDistance(toDistance(event.target.value))}
                    className="bg-surface-0 border border-border-strong rounded px-2 py-1 text-text-primary"
                >
                    <option value={FOLLOW_AUTO_ASSIGN}>
                        Same as Auto-Assign{status ? ` (${status.autoAssignDistance.toFixed(2)})` : ''}
                    </option>
                    {DISTANCES.map(distance => (
                        <option key={distance} value={distance}>
                            {distance.toFixed(2)}
                        </option>
                    ))}
                </select>
                <span className="text-xs text-text-tertiary">
                    Auto-Assign is set in Settings &gt; AI Performance (limited here to 0.40 - 0.80). Used by the next run; locked while a run is under way.
                </span>
            </label>

            <label className="flex items-center gap-2 text-sm text-text-secondary mb-3">
                <input
                    type="checkbox"
                    checked={status?.autoEnabled ?? true}
                    disabled={!status}
                    onChange={event => void setAuto(event.target.checked)}
                />
                Run automatically when no scan is running, after the named people or the distance change
            </label>

            {status?.running && (
                <div className="mb-3">
                    <div className="h-2 bg-surface-3 rounded overflow-hidden">
                        <div className="h-full bg-accent transition-all" style={{ width: `${percent}%` }} />
                    </div>
                    <p className="text-sm text-accent mt-1">
                        {status.checked.toLocaleString()} of {status.total.toLocaleString()} faces checked, {status.matched.toLocaleString()} matched so far.
                        It pauses while a scan or AI work is running.
                    </p>
                </div>
            )}

            {message && <p className="text-sm text-warning mb-2">{message}</p>}

            {status && !status.running && (
                <p className="text-xs text-text-tertiary">
                    {status.lastRun
                        ? status.lastRun.error
                            ? `Last run ${new Date(status.lastRun.completedAt).toLocaleString()} stopped by an error: ${status.lastRun.error}`
                            : `Last run ${new Date(status.lastRun.completedAt).toLocaleString()}: ${status.lastRun.matched.toLocaleString()} of ${status.lastRun.checked.toLocaleString()} unassigned faces matched a named person.`
                        : 'Has not run yet.'}
                </p>
            )}
        </div>
    )
}
