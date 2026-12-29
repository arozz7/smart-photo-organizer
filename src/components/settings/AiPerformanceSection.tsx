import { useState } from 'react'
import SettingsModal from '../SettingsModal';
import SettingsSection from './SettingsSection';
import type { AiProfile } from '../../hooks/useAiSettings';

interface AiPerformanceSectionProps {
    aiProfile: AiProfile
    backgroundDuringScan: boolean
    onProfileChange: (profile: AiProfile) => void
    onBackgroundDuringScanChange: (enabled: boolean) => void
}

/** AI Performance Profile: model profile, background tasks and the advanced model configuration dialog. */
export default function AiPerformanceSection({ aiProfile, backgroundDuringScan, onProfileChange, onBackgroundDuringScanChange }: AiPerformanceSectionProps) {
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

                    <div className="flex items-center justify-between gap-4 pt-4 border-t border-border">
                        <div>
                            <h4 className="font-medium text-text-primary">Background tasks while scanning</h4>
                            <p className="text-sm text-text-secondary mt-1">
                                Face checks and grouping normally wait until the face scan is done, so scanning runs at full speed. Turn this on to run them at the same time (the scan gets slower).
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
