/**
 * FaceCheckCard
 *
 * The Settings card of a background check that asks the vision model about faces (a few at a time, on the GPU, only when the user is away
 * unless chosen otherwise): run mode, away time, Run now, progress. The face visibility check and the picture check are two instances.
 */

import type { ReactNode } from 'react'
import { useFaceVisibility } from '../hooks/useFaceVisibility'
import { describeState } from '../utils/visibilityText'
import { RunModeControls } from './RunModeControls'

interface FaceCheckCardProps {
    title: string
    description: ReactNode
    /** What is checked, singular ("uncertain face", "face"). */
    noun: string
    /** The prefix of the check's channels (`visibility`, `picturecheck`). */
    channelPrefix?: string
}

export function FaceCheckCard({ title, description, noun, channelPrefix }: FaceCheckCardProps) {
    const { status, message, runNow, setMode, setAwayMinutes } = useFaceVisibility(channelPrefix)
    const checked = status ? status.scored + status.failed : 0
    const percent = status && status.candidates > 0 ? Math.min(100, Math.round((checked / status.candidates) * 100)) : 0

    return (
        <div className="bg-surface-1/50 rounded-lg p-4 border border-border">
            <div className="flex items-center justify-between gap-4 mb-3 flex-wrap">
                <div className="max-w-xl">
                    <h3 className="font-medium text-text-primary">{title}</h3>
                    <p className="text-sm text-text-secondary">{description}</p>
                </div>
                <button
                    onClick={() => void runNow()}
                    disabled={!status || status.state === 'scoring' || status.remaining === 0}
                    className="px-4 py-2 bg-accent hover:bg-accent-hover disabled:opacity-50 text-accent-contrast rounded-lg text-sm font-medium transition-colors whitespace-nowrap"
                >
                    {status?.state === 'scoring' ? 'Checking...' : 'Run now'}
                </button>
            </div>

            <RunModeControls settings={status} onMode={mode => void setMode(mode)} onAwayMinutes={minutes => void setAwayMinutes(minutes)} />

            {status && status.candidates > 0 && (
                <div className="mb-3">
                    <div className="h-2 bg-surface-3 rounded overflow-hidden">
                        <div className="h-full bg-accent transition-all" style={{ width: `${percent}%` }} />
                    </div>
                    <p className="text-sm text-accent mt-1">
                        {checked.toLocaleString()} of {status.candidates.toLocaleString()} {noun}s checked
                        {status.failed > 0 ? ` (${status.failed.toLocaleString()} could not be read)` : ''}.
                    </p>
                </div>
            )}

            {status && <p className="text-xs text-text-secondary">{describeState(status, noun)}</p>}
            {message && <p className="text-sm text-warning mt-2">{message}</p>}
        </div>
    )
}
