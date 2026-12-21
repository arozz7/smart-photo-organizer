import type { JobStatus } from '../../../electron/core/services/backgroundWork/jobStatus'
import { describeJobState } from '../../utils/jobWords'
import { StatusRow } from './StatusRow'

const format = (n: number) => n.toLocaleString('en-US')

/** One background job on the Queues page: its state in words, how many are left, and its last problem. */
export function JobRow({ job }: { job: JobStatus }) {
    const { tone, words } = describeJobState(job)
    const left = job.remaining !== null && job.remaining > 0 ? `${format(job.remaining)} left` : null
    const notes = [left, job.setAside ? `${format(job.setAside)} set aside` : null].filter(Boolean)

    return (
        <div className="space-y-1 text-sm">
            <StatusRow label={job.label} tone={tone}>{words}</StatusRow>
            {notes.length > 0 && <p className="text-xs text-text-secondary tabular-nums">{notes.join(' · ')}</p>}
            {job.lastProblem && <p className="text-xs text-warning">{job.lastProblem}</p>}
            {job.controls.includes('mode') && <p className="text-xs text-text-tertiary">When it runs is chosen in Settings.</p>}
        </div>
    )
}
