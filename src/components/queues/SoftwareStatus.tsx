import type { SystemStatus } from '../../types/systemStatus'
import { useAppVersion } from '../../hooks/useAppVersion'
import { StatusRow, StatusSection } from './StatusRow'

const gigabytes = (bytes: number) => (bytes / 1024 ** 3).toFixed(1)

/** The AI runtime, graphics memory and versions. */
export function SoftwareStatus({ status }: { status: SystemStatus }) {
    const { system } = status
    const version = useAppVersion()
    const memory = system.gpu_memory
    // Without the runtime the graphics card cannot be used, unless Python brought its own CUDA libraries.
    const runtimeNeeded = !system.ai_runtime_found && !system.cuda_available

    return (
        <StatusSection title="Software and memory">
            <StatusRow
                label="AI runtime"
                tone={system.ai_runtime_found ? 'good' : runtimeNeeded ? 'warn' : undefined}
                title={system.ai_runtime_path}
            >
                {system.ai_runtime_found ? 'Found' : 'Not installed'}
            </StatusRow>
            <p className="text-xs text-text-tertiary break-all">{system.ai_runtime_path}</p>
            <StatusRow label="Graphics memory">
                {memory
                    ? `${gigabytes(memory.used_bytes)} of ${gigabytes(memory.total_bytes)} GB in use (all apps)`
                    : system.cuda_available ? 'Shown once the graphics card is in use' : 'No graphics card in use'}
            </StatusRow>
            <StatusRow label="App">{version}</StatusRow>
            <StatusRow label="Torch">{system.torch}</StatusRow>
            <StatusRow label="ONNX Runtime">{system.onnxruntime}</StatusRow>
            <StatusRow label="OpenCV">{system.opencv}</StatusRow>
        </StatusSection>
    )
}
