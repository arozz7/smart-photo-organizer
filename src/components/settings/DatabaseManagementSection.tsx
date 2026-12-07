import { useState } from 'react'
import { useAI } from '../../context/AIContext';
import { FaceDataHealthCard } from '../FaceDataHealthCard';
import { ParkedFacesCard } from '../ParkedFacesCard';
import { RematchCard } from '../RematchCard';
import { FaceVisibilityCard } from '../FaceVisibilityCard';
import { PictureCheckCard } from '../PictureCheckCard';
import { AssignedCheckCard } from '../AssignedCheckCard';
import { IgnoredFacesCleanupCard } from '../IgnoredFacesCleanupCard';
import { BackgroundAiCard } from '../BackgroundAiCard';
import SettingsSection from './SettingsSection';
import FactoryResetModal from './FactoryResetModal';
import { useDatabaseMaintenance } from '../../hooks/useDatabaseMaintenance';

/** Database Management: tag cleanup, face maintenance, factory reset, blur scores and face data health. */
export default function DatabaseManagementSection() {
    const { calculatingBlur, blurProgress, calculateBlurScores } = useAI();
    const { message, clearing, clearAiTags, cleanupTags, removeDuplicateFaces } = useDatabaseMaintenance();
    const [showResetConfirm, setShowResetConfirm] = useState(false)

    return (
        <>
            <SettingsSection title="Database Management">
                <div className="bg-surface-1 p-6 rounded-lg border border-border space-y-4">
                    <div className="flex justify-between items-center gap-4 flex-wrap">
                        <div>
                            <h4 className="font-medium text-text-primary">Clear AI Tags</h4>
                            <p className="text-sm text-text-secondary mt-1">
                                Remove all AI-generated tags.
                            </p>
                        </div>
                        <button
                            onClick={clearAiTags}
                            disabled={clearing}
                            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${clearing
                                ? 'bg-surface-3 cursor-not-allowed opacity-50'
                                : 'bg-danger/10 hover:bg-danger/15 text-danger border border-danger'
                                }`}
                        >
                            {clearing ? 'Clearing...' : 'Clear Tags'}
                        </button>
                    </div>

                    <div className="flex justify-between items-center gap-4 flex-wrap border-t border-border pt-4 mt-4">
                        <div>
                            <h4 className="font-medium text-text-primary">Cleanup & Optimize Tags</h4>
                            <p className="text-sm text-text-secondary mt-1">
                                Split multi-word tags, enforce lowercase, and remove duplicates.
                                <br />
                                <span className="text-warning font-semibold text-xs">⚠️ Destructive: Modifies existing tag database.</span>
                            </p>
                        </div>
                        <button
                            onClick={cleanupTags}
                            className="px-4 py-2 rounded-md text-sm font-medium bg-surface-2 hover:bg-surface-3 text-text-primary transition-colors border border-border-strong"
                        >
                            Cleanup Tags
                        </button>
                    </div>

                    {message && (
                        <div className={`p-3 rounded text-sm ${message.includes('Success') ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger'}`}>
                            {message}
                        </div>
                    )}

                    <div className="flex justify-between items-center border-t border-border pt-4 mt-4 flex-wrap gap-4">
                        <div>
                            <h4 className="font-medium text-text-primary">Maintenance</h4>
                        </div>
                        <div className="flex gap-3 flex-wrap">
                            <button
                                onClick={removeDuplicateFaces}
                                className="px-4 py-2 rounded-md text-sm font-medium bg-surface-2 hover:bg-surface-3 text-text-primary border border-border-strong"
                            >
                                Deduplicate Faces
                            </button>
                            <button
                                onClick={() => setShowResetConfirm(true)}
                                className="px-4 py-2 rounded-md text-sm font-medium bg-danger/10 hover:bg-danger/15 text-danger border border-danger"
                            >
                                Factory Reset
                            </button>
                        </div>
                    </div>

                    <div className="flex justify-between items-center border-t border-border pt-4 mt-4 flex-wrap gap-4">
                        <div>
                            <h4 className="font-medium text-text-primary">Blur Scores</h4>
                            <p className="text-sm text-text-secondary mt-1 max-w-xs">
                                Calculate blur scores for existing faces.
                            </p>
                        </div>
                        <div className="flex items-center gap-3">
                            {calculatingBlur && (
                                <span className="text-sm text-info font-mono">
                                    {blurProgress.current} / {blurProgress.total}
                                </span>
                            )}
                            <button
                                onClick={calculateBlurScores}
                                disabled={calculatingBlur}
                                className="px-4 py-2 rounded-md text-sm font-medium bg-surface-2 hover:bg-surface-3 text-text-primary border border-border-strong disabled:opacity-50"
                            >
                                {calculatingBlur ? 'Calculated...' : 'Calculate Scores'}
                            </button>
                        </div>
                    </div>

                    {/* Unified Face Data Health */}
                    <div className="border-t border-border pt-4 mt-4">
                        <FaceDataHealthCard />
                    </div>

                    {/* Read-only count of faces that would be set aside from review (docs/plans/review-queue-parking-plan.md) */}
                    <div className="border-t border-border pt-4 mt-4">
                        <ParkedFacesCard />
                    </div>

                    {/* One-off removal of the data of ignored faces (Remove: not a face), after a backup copy */}
                    <div className="border-t border-border pt-4 mt-4">
                        <IgnoredFacesCleanupCard />
                    </div>

                    {/* Matches unassigned faces against people named since they were scanned (unconfirmed, undoable) */}
                    <div className="border-t border-border pt-4 mt-4">
                        <RematchCard />
                    </div>

                    {/* Asks the vision model about uncertain faces to improve the Not a Face? list (ranks suggestions only) */}
                    <div className="border-t border-border pt-4 mt-4">
                        <BackgroundAiCard job="faceCheck" />
                        <BackgroundAiCard job="captions" />
                        <FaceVisibilityCard />
                        <PictureCheckCard />
                        <AssignedCheckCard />
                    </div>
                </div>
            </SettingsSection>

            {showResetConfirm && <FactoryResetModal onClose={() => setShowResetConfirm(false)} />}
        </>
    )
}
