/**
 * BackgroundAiCard
 *
 * A Settings card that says when one background job may use the GPU: the photo captions, or the face verification.
 */

import { useBackgroundAi, type BackgroundJob } from '../hooks/useBackgroundAi'
import { RunModeControls } from './RunModeControls'

const CARDS: Record<BackgroundJob, { title: string; description: string }> = {
    captions: {
        title: 'Captions and Smart Tags',
        description:
            'When the app writes photo descriptions and tags in the background. Uses the GPU and pauses for scans. ' +
            'Smart Tags settings still decide whether captions are made at all.',
    },
    faceCheck: {
        title: 'Face Verification',
        description:
            'When the app asks the vision model about uncertain and unmatched face detections. Faces it answers "no" for are ' +
            'listed under People > Edge Cases > Check > Unsure detections > Background check for you to decide: nothing is ignored by it. ' +
            'The model is often wrong about real faces. A box holding several people may still be split into one face each. ' +
            'Uses the GPU and pauses for scans.',
    },
}

export function BackgroundAiCard({ job }: { job: BackgroundJob }) {
    const { settings, message, setMode, setAwayMinutes } = useBackgroundAi(job)

    return (
        <div className="bg-surface-1/50 rounded-lg p-4 border border-border">
            <div className="max-w-xl mb-3">
                <h3 className="font-medium text-text-primary">{CARDS[job].title}</h3>
                <p className="text-sm text-text-secondary">{CARDS[job].description}</p>
            </div>
            <RunModeControls settings={settings} onMode={setMode} onAwayMinutes={setAwayMinutes} />
            {message && <p className="text-sm text-warning">{message}</p>}
        </div>
    )
}
