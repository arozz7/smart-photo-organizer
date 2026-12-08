/**
 * The repair of blurry faces on the Background Work card: shown only while there is something to repair.
 */
import { useFaceRepair } from '../../hooks/useFaceRepair'
import type { FaceRepairStatus } from '../../../electron/core/services/FaceRepairService'
import { formatDuration } from '../../utils/queueEstimate'
import { ProgressBar } from './ProgressBar'
import { StatusRow, type Tone } from './StatusRow'

const format = (n: number) => n.toLocaleString('en-US')

const STATES: Record<FaceRepairStatus['state'], { tone: Tone; words: string }> = {
    off: { tone: 'warn', words: 'Not running' },
    running: { tone: 'busy', words: 'Running' },
    waiting: { tone: 'warn', words: 'Waiting for the scan' },
    retrying: { tone: 'warn', words: 'Trying again soon' },
}

function timeLeft({ state, secondsLeft }: FaceRepairStatus): string {
    if (state !== 'running') return ''
    if (secondsLeft === null) return 'Time left is shown shortly'
    return secondsLeft < 60 ? 'Less than a minute left' : `About ${formatDuration(secondsLeft)} left`
}

function Progress({ status }: { status: FaceRepairStatus }) {
    return (
        <>
            <ProgressBar label="Blurry face repair progress" done={status.done} total={status.done + status.waiting} />
            <div className="flex justify-between gap-4 text-xs text-text-secondary tabular-nums">
                <span>{format(status.done)} done, {format(status.waiting)} left</span>
                <span>{timeLeft(status)}</span>
            </div>
        </>
    )
}

export function FaceRepairRow() {
    const { status, busy, start, pause } = useFaceRepair()
    if (!status || (status.state === 'off' && status.waiting + status.skipped === 0)) return null

    const off = status.state === 'off'
    const { tone, words } = STATES[status.state]
    const startLabel = busy ? 'Backing up…' : status.waiting > 0 ? 'Start repair' : 'Try again'

    return (
        <div className="space-y-1 text-sm">
            <StatusRow label="Blurry face repair" tone={tone}>{words}</StatusRow>
            {off && status.waiting > 0 && (
                <p className="text-xs text-text-secondary">
                    {format(status.waiting)} faces were described by a model the app no longer uses, so they cannot be
                    matched. Repairing reads their photos again and keeps names. Your library is backed up first.
                </p>
            )}
            {(!off || status.done > 0) && <Progress status={status} />}
            {status.skipped > 0 && (
                <p className="text-xs text-text-secondary">
                    {format(status.skipped)} faces could not be read. They can be tried again once the others are done.
                </p>
            )}
            {status.error && <p role="alert" className="text-xs text-danger">{status.error}</p>}
            <button
                onClick={off ? start : pause}
                disabled={busy}
                className="px-3 py-1 rounded border border-border-strong bg-surface-2 hover:bg-surface-3 text-text-primary disabled:opacity-50"
            >
                {off ? startLabel : 'Pause'}
            </button>
        </div>
    )
}
