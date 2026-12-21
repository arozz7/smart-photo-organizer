import { useAI } from '../../context/AIContext'
import { FaceDetectionStatus, VisionStatus } from './EngineStatus'
import { SearchIndexStatus } from './SearchIndexStatus'
import { SoftwareStatus } from './SoftwareStatus'

const MODES = {
    GPU: { symbol: '✓', color: 'bg-success/10 text-success border-success' },
    CPU: { symbol: '', color: 'bg-surface-2 text-text-primary border-border-strong' },
    SAFE_MODE: { symbol: '!', color: 'bg-warning/10 text-warning border-warning' },
    UNKNOWN: { symbol: '', color: 'bg-surface-2 text-text-secondary border-border-strong' },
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
        <div className="bg-surface-1 p-6 rounded-lg border border-border space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-2">
                <h3 className="text-lg font-medium text-text-primary">System Status</h3>
                <span className={`px-2 py-0.5 rounded text-xs font-bold border ${MODES[aiMode].color}`}>
                    {MODES[aiMode].symbol && <span aria-hidden="true">{MODES[aiMode].symbol} </span>}
                    <span>{label}</span>
                </span>
            </div>

            {!systemStatus ? (
                <div className="text-sm text-text-tertiary">Loading status...</div>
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
