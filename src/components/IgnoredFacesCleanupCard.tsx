import { useState } from 'react'
import ConfirmationModal from './ConfirmationModal'
import { useIgnoredFaceCleanup } from '../hooks/useIgnoredFaceCleanup'

const format = (count: number) => count.toLocaleString('en-US')
const faces = (count: number) => `${format(count)} ${count === 1 ? 'face' : 'faces'}`

/**
 * Settings > Database Management: removes ignored faces for good (see Remove: not a face). A copy of the library is made first; the run goes in
 * batches, can be stopped, and what was removed stays removed. Meant to be used once, and again whenever many faces were ignored.
 */
export function IgnoredFacesCleanupCard() {
    const { counts, chosen, chosenTotal, toggle, status, running, error, start, stop } = useIgnoredFaceCleanup()
    const [asking, setAsking] = useState(false)

    const finished = status && (status.state === 'done' || status.state === 'stopped')
    const kept = status && status.refused > 0 ? ` ${faces(status.refused)} ${status.refused === 1 ? 'was' : 'were'} kept because they belong to a person.` : ''

    return (
        <div className="flex flex-col gap-3">
            <div>
                <h4 className="font-medium text-text-primary">Clean up ignored faces</h4>
                <p className="text-sm text-text-secondary mt-1">
                    Ignore only hides a face; its data stays in the library. This removes the data of the ignored faces for good (only the place of the box is kept,
                    so a rescan does not find the same hand or flower again). A copy of your library is made first. It cannot be undone, and the faces of a person are never removed.
                </p>
            </div>

            <div className="flex flex-col gap-1 text-sm text-text-primary">
                <label className="flex items-center gap-2">
                    <input type="checkbox" checked={chosen.user} disabled={running || !counts} onChange={() => toggle('user')} className="accent-danger" />
                    Ignored by you {counts && <span className="text-text-secondary">({faces(counts.user)})</span>}
                </label>
                <label className="flex items-center gap-2">
                    <input type="checkbox" checked={chosen.background} disabled={running || !counts} onChange={() => toggle('background')} className="accent-danger" />
                    Ignored by the background check {counts && <span className="text-text-secondary">({faces(counts.background)})</span>}
                </label>
            </div>

            {running && status && (
                <p className="text-sm text-info font-mono">
                    {status.state === 'backing-up' ? 'Making a copy of your library first...' : `${format(status.removed)} of ${format(status.total)} removed`}
                </p>
            )}
            {!running && finished && status && (
                <p className="text-sm text-text-secondary">
                    {status.state === 'stopped' ? 'Stopped: ' : ''}removed {faces(status.removed)}.{kept}
                </p>
            )}
            {(error || (status?.state === 'error' && status.error)) && <p className="text-sm text-danger">{error ?? status?.error}</p>}

            <div>
                {running ? (
                    <button onClick={() => { void stop() }} className="px-4 py-2 rounded-md text-sm font-medium bg-surface-2 hover:bg-surface-3 text-text-primary border border-border-strong">
                        Stop
                    </button>
                ) : (
                    <button
                        onClick={() => setAsking(true)}
                        disabled={chosenTotal === 0}
                        className="px-4 py-2 rounded-md text-sm font-medium bg-danger/10 hover:bg-danger/15 text-danger border border-danger disabled:opacity-50"
                    >
                        Remove ignored faces
                    </button>
                )}
            </div>

            <ConfirmationModal
                open={asking}
                onOpenChange={setAsking}
                title="Clean up ignored faces"
                description={`Remove ${format(chosenTotal)} ignored ${chosenTotal === 1 ? 'face' : 'faces'}? A copy of your library is made first, which needs free disk space about the size of the library. The data of these faces is then deleted for good and this cannot be undone.`}
                confirmLabel="Remove"
                variant="danger"
                onConfirm={async () => {
                    setAsking(false)
                    await start()
                }}
            />
        </div>
    )
}
