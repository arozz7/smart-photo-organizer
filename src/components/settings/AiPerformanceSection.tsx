import { useState } from 'react'
import SettingsModal from '../SettingsModal';
import SettingsSection from './SettingsSection';
import type { AiProfile, CaptionTiming } from '../../hooks/useAiSettings';

interface AiPerformanceSectionProps {
    aiProfile: AiProfile
    vlmEnabled: boolean
    captionTiming: CaptionTiming
    backgroundDuringScan: boolean
    onProfileChange: (profile: AiProfile) => void
    onVlmToggle: () => void
    onCaptionTimingChange: (timing: CaptionTiming) => void
    onBackgroundDuringScanChange: (enabled: boolean) => void
}

/** AI Performance Profile: model profile, Smart Tags (VLM), background tasks and the advanced model configuration dialog. */
export default function AiPerformanceSection({ aiProfile, vlmEnabled, captionTiming, backgroundDuringScan, onProfileChange, onVlmToggle, onCaptionTimingChange, onBackgroundDuringScanChange }: AiPerformanceSectionProps) {
    const [showSettingsModal, setShowSettingsModal] = useState(false);

    return (
        <>
            <SettingsModal
                open={showSettingsModal}
                onOpenChange={setShowSettingsModal}
            />

            <SettingsSection title="AI Performance Profile">
                <div className="bg-surface-1 p-6 rounded-lg border border-border space-y-4">
                    <div className="flex justify-between items-center gap-4 flex-wrap">
                        <div>
                            <h4 className="font-medium text-text-primary">Model Selection</h4>
                            <p className="text-sm text-text-secondary mt-1">
                                Choose the balance between speed and accuracy.
                            </p>
                        </div>
                        <select
                            aria-label="AI model profile"
                            className="bg-surface-2 text-text-primary text-sm px-3 py-2 rounded focus:ring-1 focus:ring-accent outline-none border border-border-strong"
                            value={aiProfile}
                            onChange={(e) => onProfileChange(e.target.value as AiProfile)}
                        >
                            <option value="balanced">Balanced (Faster)</option>
                            <option value="high">High Accuracy (Requires ~2GB+ VRAM/RAM)</option>
                        </select>
                    </div>
                    <div className="text-xs text-text-tertiary bg-surface-0 p-3 rounded">
                        <ul className="list-disc list-inside space-y-1">
                            <li><strong>Balanced:</strong> Uses standard models. Good for most users. Fast scanning.</li>
                            <li><strong>High Accuracy:</strong> Uses <code>clip-vit-large</code> for superior tagging. Scanning will be slower.</li>
                        </ul>
                    </div>

                    {/* Smart Tags Toggle (Added for visibility) */}
                    <div className="flex items-center justify-between pt-4 border-t border-border">
                        <div className="flex flex-col gap-1">
                            <h4 className="font-medium text-text-primary">Smart Tags (VLM)</h4>
                            <p className="text-sm text-text-secondary">
                                Use AI (SmolVLM) to describe photos and generate search tags.
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className={`text-xs font-bold ${vlmEnabled ? 'text-success' : 'text-text-tertiary'}`}>
                                {vlmEnabled ? 'ENABLED' : 'DISABLED'}
                            </span>
                            <button
                                onClick={onVlmToggle}
                                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-gray-900 ${vlmEnabled ? 'bg-accent' : 'bg-surface-2'
                                    }`}
                            >
                                <span
                                    className={`inline-block h-4 w-4 transform rounded-full bg-text-primary transition-transform ${vlmEnabled ? 'translate-x-6' : 'translate-x-1'
                                        }`}
                                />
                            </button>
                        </div>
                    </div>

                    {vlmEnabled && (
                        <div className="flex justify-between items-center gap-4 flex-wrap">
                            <div>
                                <h4 className="font-medium text-text-primary">Descriptions and tags</h4>
                                <p className="text-sm text-text-secondary mt-1">
                                    In the background they follow the face scan when nothing else is working, so scanning is about four times faster. While scanning, each photo waits for its description.
                                </p>
                            </div>
                            <select
                                aria-label="When to make descriptions and tags"
                                className="bg-surface-2 text-text-primary text-sm px-3 py-2 rounded focus:ring-1 focus:ring-accent outline-none border border-border-strong"
                                value={captionTiming}
                                onChange={(e) => onCaptionTimingChange(e.target.value as CaptionTiming)}
                            >
                                <option value="background">In the background (faster scans)</option>
                                <option value="scan">While scanning</option>
                            </select>
                        </div>
                    )}

                    <div className="flex items-center justify-between gap-4 pt-4 border-t border-border">
                        <div>
                            <h4 className="font-medium text-text-primary">Background tasks while scanning</h4>
                            <p className="text-sm text-text-secondary mt-1">
                                Face checks, grouping and descriptions normally wait until the face scan is done, so scanning runs at full speed. Turn this on to run them at the same time (the scan gets slower).
                            </p>
                        </div>
                        <input
                            type="checkbox"
                            aria-label="Run background tasks while scanning"
                            className="h-5 w-5 shrink-0 accent-accent"
                            checked={backgroundDuringScan}
                            onChange={(e) => onBackgroundDuringScanChange(e.target.checked)}
                        />
                    </div>

                    {/* Advanced Configuration (Moved from Header) */}
                    <div className="flex items-center justify-between pt-4 border-t border-border">
                        <div>
                            <h4 className="font-medium text-text-primary">Advanced Configuration</h4>
                            <p className="text-sm text-text-secondary">
                                Manage downloaded models and fine-tune detection thresholds.
                            </p>
                        </div>
                        <button
                            onClick={() => setShowSettingsModal(true)}
                            className="px-4 py-2 bg-info hover:bg-info/90 text-surface-0 rounded-md text-sm font-medium transition-colors border border-info/50"
                        >
                            Configure Models
                        </button>
                    </div>
                </div>
            </SettingsSection>
        </>
    )
}
