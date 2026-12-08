import { useState } from 'react'
import ScanWarningsModal from '../ScanWarningsModal';
import SettingsSection from './SettingsSection';

/** Health & Logs: opens the list of corrupt files and errors found while scanning. */
export default function HealthLogsSection() {
    const [showWarningsModal, setShowWarningsModal] = useState(false);

    return (
        <>
            <ScanWarningsModal
                isOpen={showWarningsModal}
                onClose={() => setShowWarningsModal(false)}
            />

            {/* Scan Errors / Warnings */}
            <SettingsSection title="Health & Logs" className="space-y-4 pt-8">
                <div className="bg-surface-1 p-6 rounded-lg border border-border flex justify-between items-center">
                    <div>
                        <h4 className="font-medium text-text-primary">Scan Warnings</h4>
                        <p className="text-sm text-text-secondary mt-1">
                            View corrupt files or errors encountered during scanning.
                        </p>
                    </div>
                    <button
                        onClick={() => setShowWarningsModal(true)}
                        className="px-4 py-2 rounded-md text-sm font-medium bg-surface-2 hover:bg-surface-3 text-text-primary border border-border-strong"
                    >
                        View Warnings
                    </button>
                </div>
            </SettingsSection>
        </>
    )
}
