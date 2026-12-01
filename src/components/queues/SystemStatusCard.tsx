import { useAI } from '../../context/AIContext'
import { FaceDetectionStatus, VisionStatus } from './EngineStatus'
import { SearchIndexStatus } from './SearchIndexStatus'
import { SoftwareStatus } from './SoftwareStatus'

const MODES = {
    GPU: { symbol: '✓', color: 'bg-green-900 text-green-400 border-green-700' },
    CPU: { symbol: '', color: 'bg-gray-700 text-gray-200 border-gray-600' },
    SAFE_MODE: { symbol: '!', color: 'bg-amber-900 text-amber-300 border-amber-700' },
    UNKNOWN: { symbol: '', color: 'bg-gray-700 text-gray-400 border-gray-600' },
}

/** What the AI engine is running on and which of its parts are ready. */
export function SystemStatusCard() {
    const { systemStatus, aiMode } = useAI()
    const label = {
        GPU: `Graphics card${systemStatus?.system.cuda_available ? `: ${systemStatus.system.cuda_device}` : ''}`,
        CPU: 'Processor only',
        SAFE_MODE: 'Safe mode',
        UNKNOWN: 'Checking engine',
    }[aiMode]

    return (
        <div className="bg-gray-800 p-6 rounded-lg border border-gray-700 space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-2">
                <h3 className="text-lg font-medium text-white">System Status</h3>
                <span className={`px-2 py-0.5 rounded text-xs font-bold border ${MODES[aiMode].color}`}>
                    {MODES[aiMode].symbol && <span aria-hidden="true">{MODES[aiMode].symbol} </span>}
                    <span>{label}</span>
                </span>
            </div>

            {!systemStatus ? (
                <div className="text-sm text-gray-500">Loading status...</div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                    <FaceDetectionStatus status={systemStatus} />
                    <VisionStatus status={systemStatus} />
                    <SearchIndexStatus status={systemStatus} />
                    <SoftwareStatus status={systemStatus} />
                </div>
            )}
        </div>
    )
}
