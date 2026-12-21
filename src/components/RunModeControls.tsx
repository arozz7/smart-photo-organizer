/**
 * RunModeControls
 *
 * "When may this background work run?": the run mode and, for "only when I am away", how long without input counts as away.
 * Shared by the face check cards and the captions and verification card.
 */

import type { RunMode } from '../hooks/useFaceVisibility'

const MODES: { value: RunMode; label: string }[] = [
    { value: 'away', label: 'Only when I am away' },
    { value: 'always', label: 'Whenever no scan or AI work is running' },
    { value: 'off', label: 'Off' },
]

/** Choices for how long without keyboard or mouse input counts as "away" (the services accept 1 to 60 minutes). */
const AWAY_MINUTES = [1, 2, 5, 10, 15, 30, 60]

interface RunModeControlsProps {
    /** Undefined until the saved choice has been read. */
    settings?: { mode: RunMode; awayMinutes: number } | null
    onMode: (mode: RunMode) => void
    onAwayMinutes: (minutes: number) => void
}

export function RunModeControls({ settings, onMode, onAwayMinutes }: RunModeControlsProps) {
    return (
        <div className="flex items-center gap-4 flex-wrap mb-3 text-sm text-text-secondary">
            <label className="flex items-center gap-2">
                Run
                <select
                    aria-label="When to run"
                    value={settings?.mode ?? 'away'}
                    disabled={!settings}
                    onChange={event => onMode(event.target.value as RunMode)}
                    className="bg-surface-0 border border-border-strong rounded px-2 py-1 text-text-primary"
                >
                    {MODES.map(mode => <option key={mode.value} value={mode.value}>{mode.label}</option>)}
                </select>
            </label>
            {settings?.mode === 'away' && (
                <label className="flex items-center gap-2">
                    Away means no keyboard or mouse input for
                    <select
                        aria-label="Minutes away"
                        value={settings.awayMinutes}
                        onChange={event => onAwayMinutes(Number(event.target.value))}
                        className="bg-surface-0 border border-border-strong rounded px-2 py-1 text-text-primary"
                    >
                        {AWAY_MINUTES.map(minutes => <option key={minutes} value={minutes}>{minutes} {minutes === 1 ? 'minute' : 'minutes'}</option>)}
                    </select>
                </label>
            )}
        </div>
    )
}
