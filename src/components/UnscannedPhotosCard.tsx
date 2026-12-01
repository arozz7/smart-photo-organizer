/**
 * UnscannedPhotosCard
 *
 * Queues page card: how much of the library has been scanned, and a switch that works through the photos that were not.
 */

import type { useUnscannedScan } from '../hooks/useUnscannedScan'
import { LibraryRing } from './queues/LibraryRing'

const format = (n: number) => n.toLocaleString('en-US')
const plural = (n: number, one: string, many: string) => `${format(n)} ${n === 1 ? one : many}`

export function UnscannedPhotosCard({ scan }: { scan: ReturnType<typeof useUnscannedScan> }) {
    const { status, message, setEnabled } = scan

    return (
        <div className="bg-gray-800 p-6 rounded-lg border border-gray-700 space-y-3">
            <h3 className="text-lg font-medium text-white">Photos Not Yet Scanned</h3>

            {status && <LibraryRing scanned={status.scanned} waiting={status.waiting} failed={status.failed} missing={status.missing} />}

            {status && status.waiting === 0 && <p className="text-sm text-green-400">✓ No photos are waiting to be scanned.</p>}

            {status && status.waiting > 0 && (
                <>
                    <p className="text-sm text-gray-400">
                        {status.enabled
                            ? 'They are being added to the queue 500 at a time. Pause and Resume work as usual; the switch is remembered.'
                            : 'Switch this on to add all waiting photos to the queue, 500 at a time, until none are left.'}
                    </p>
                    <button
                        onClick={() => void setEnabled(!status.enabled)}
                        className={`w-full py-2 rounded font-medium text-white transition-colors ${status.enabled
                            ? 'bg-gray-700 hover:bg-gray-600'
                            : 'bg-indigo-600 hover:bg-indigo-500'}`}
                    >
                        {status.enabled ? 'Stop adding photos' : 'Scan them all'}
                    </button>
                </>
            )}

            {status && status.unreachable > 0 && (
                <p className="text-sm text-amber-300">
                    {plural(status.unreachable, 'file', 'files')} could not be reached and {status.unreachable === 1 ? 'was' : 'were'} left
                    waiting. Connect the drive, then switch this off and on again.
                </p>
            )}
            {status && status.failed > 0 && (
                <p className="text-xs text-gray-500">
                    {plural(status.failed, 'photo', 'photos')} could not be scanned and {status.failed === 1 ? 'is' : 'are'} not retried.
                </p>
            )}
            {message && <p className="text-sm text-amber-300">{message}</p>}
        </div>
    )
}
