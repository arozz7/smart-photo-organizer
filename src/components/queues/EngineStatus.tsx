/** The AI engine's parts: face detection, the vision model and photo enhancement. */
import type { SystemStatus } from '../../types/systemStatus'
import { useDescriptionMode } from '../../hooks/useDescriptionMode'
import { StatusRow, StatusSection } from './StatusRow'

export function FaceDetectionStatus({ status }: { status: SystemStatus }) {
    const { insightface, system } = status
    const onCard = insightface.providers?.[0]?.startsWith('CUDA') ?? false
    const slow = insightface.loaded && !onCard && system.cuda_available

    return (
        <StatusSection title="Face detection (InsightFace)">
            <StatusRow label="Face detection" tone={slow ? 'warn' : insightface.loaded ? 'good' : undefined}>
                {!insightface.loaded ? 'Not loaded yet'
                    : onCard ? 'Graphics card'
                        : slow ? 'Processor, although a graphics card is available' : 'Processor'}
            </StatusRow>
            <StatusRow label="Detection threshold">{insightface.det_thresh}</StatusRow>
        </StatusSection>
    )
}

export function VisionStatus({ status }: { status: SystemStatus }) {
    const { vlm, enhancement } = status
    const descriptions = useDescriptionMode()

    return (
        <StatusSection title="Descriptions and enhancement">
            <StatusRow label="Vision model" tone={vlm.loaded ? 'good' : undefined} title={vlm.model}>
                {vlm.loaded
                    ? `Loaded on the ${vlm.device === 'cuda' ? 'graphics card' : 'processor'}`
                    : 'Not loaded (loads when needed)'}
            </StatusRow>
            {descriptions && <StatusRow label="Photo descriptions">{descriptions}</StatusRow>}
            <StatusRow
                label="Photo enhancement"
                tone={enhancement?.state === 'available' ? 'good' : enhancement?.state === 'unavailable' ? 'bad' : undefined}
            >
                {enhancement?.state === 'available' ? 'Available'
                    : enhancement?.state === 'unavailable' ? 'Could not load'
                        : 'Not used since the engine started'}
            </StatusRow>
            {enhancement?.reason && <p className="text-xs text-text-tertiary break-words">{enhancement.reason}</p>}
        </StatusSection>
    )
}
