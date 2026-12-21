import type { JobStatus } from '../../electron/core/services/backgroundWork/jobStatus'
import type { Tone } from '../components/queues/StatusRow'

/** How a background job's state is worded and coloured on the Queues page. */
export function describeJobState(job: JobStatus): { tone: Tone; words: string } {
    switch (job.state) {
        case 'running': return { tone: 'busy', words: 'Running' }
        case 'waiting-for-scan': return { tone: 'warn', words: 'Waiting for the scan' }
        case 'waiting-until-away': return { tone: 'warn', words: 'Waiting until you are away' }
        case 'off': return { tone: 'warn', words: 'Off' }
        case 'nothing-to-do': return { tone: 'good', words: 'Nothing to do' }
        case 'cannot-run': return { tone: 'bad', words: job.detail ? `Cannot run: ${job.detail}` : 'Cannot run' }
    }
}

/** Whether the job is doing work right now (running, with something left or an amount that is not counted). */
export const isWorking = (job: JobStatus): boolean => job.state === 'running' && job.remaining !== 0
