/**
 * BackgroundWorkCard
 *
 * Queues page card: the jobs the app does in the background. Face grouping with its progress, the other jobs one row each
 * (asked every few seconds while the page is open), and the face repair while it is needed.
 */

import { useAI } from '../../context/AIContext'
import { useBackgroundWork } from '../../hooks/useBackgroundWork'
import type { JobStatus } from '../../../electron/core/services/backgroundWork/jobStatus'
import type { GroupingStatus } from '../../../electron/core/services/groupingStatus'
import { formatDuration } from '../../utils/queueEstimate'
import { FaceRepairRow } from './FaceRepairRow'
import { JobRow } from './JobRow'
import { ProgressBar } from './ProgressBar'
import { StatusRow, type Tone } from './StatusRow'

/** How often the page asks; the counts behind it are cached for a minute on the main process. */
const POLL_MS = 5_000
/** Face grouping has its own row, with a progress bar fed every second while it runs. */
const GROUPING_JOB = 'grouping'

/** A job with nothing to show: finished or turned off, and no problem to report. These are folded away. */
const isQuiet = (job: JobStatus) => (job.state === 'nothing-to-do' || job.state === 'off') && !job.lastProblem

const format = (n: number) => n.toLocaleString('en-US')
const clockTime = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

function describeState({ state, waitingFor, retryAt }: GroupingStatus): { tone: Tone; words: string } {
    switch (state) {
        case 'running': return { tone: 'busy', words: 'Running' }
        case 'waiting': return { tone: 'warn', words: waitingFor === 'recheck' ? 'Waiting for the face re-check' : 'Waiting for the scan' }
        case 'retrying': return { tone: 'warn', words: retryAt ? `Trying again at ${clockTime(retryAt)}` : 'Trying again soon' }
        case 'idle': return { tone: 'good', words: 'Nothing to group' }
    }
}

function timeLeft({ state, secondsLeft }: GroupingStatus): string {
    if (state !== 'running') return ''
    if (secondsLeft === null) return 'Time left is shown shortly'
    return secondsLeft < 60 ? 'Less than a minute left' : `About ${formatDuration(secondsLeft)} left`
}

function GroupingRow({ status }: { status: GroupingStatus }) {
    const { tone, words } = describeState(status)

    return (
        <div className="space-y-1 text-sm">
            <StatusRow label="Face grouping" tone={tone}>{words}</StatusRow>
            {status.state !== 'idle' && (
                <>
                    <ProgressBar label="Face grouping progress" done={status.offset} total={status.total} />
                    <div className="flex justify-between gap-4 text-xs text-text-secondary tabular-nums">
                        <span>{format(status.offset)} grouped, {format(status.remaining)} left</span>
                        <span>{timeLeft(status)}</span>
                    </div>
                </>
            )}
        </div>
    )
}

export function BackgroundWorkCard() {
    const { bucketingStatus } = useAI()
    const otherJobs = useBackgroundWork(POLL_MS).filter(job => job.id !== GROUPING_JOB)
    const quiet = otherJobs.filter(isQuiet)
    const active = otherJobs.filter(job => !isQuiet(job))

    return (
        <div className="bg-surface-2 p-6 rounded-lg border border-border space-y-3">
            <h3 className="text-lg font-medium text-text-primary">Background Work</h3>
            {active.map(job => <JobRow key={job.id} job={job} />)}
            <GroupingRow status={bucketingStatus} />
            <FaceRepairRow />
            {quiet.length > 0 && (
                <details className="text-sm space-y-2">
                    <summary className="cursor-pointer text-text-secondary">
                        {quiet.length} more {quiet.length === 1 ? 'job has' : 'jobs have'} nothing to do or {quiet.length === 1 ? 'is' : 'are'} off
                    </summary>
                    <div className="space-y-3 pt-2">
                        {quiet.map(job => <JobRow key={job.id} job={job} />)}
                    </div>
                </details>
            )}
        </div>
    )
}
