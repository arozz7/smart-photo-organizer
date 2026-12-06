
import React, { useState, useEffect } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as Slider from '@radix-ui/react-slider';
import * as Switch from '@radix-ui/react-switch';
import * as Tooltip from '@radix-ui/react-tooltip';
import * as Tabs from '@radix-ui/react-tabs';
import { InfoCircledIcon, DownloadIcon, Cross2Icon } from '@radix-ui/react-icons';
import { useAlert } from '../context/AlertContext';
import ModelDownloader from './ModelDownloader';
import { usePendingVerifications } from '../hooks/usePendingVerifications';

interface SettingsModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

interface AISettings {
    faceDetectionThreshold: number;
    faceSimilarityThreshold: number;
    faceBlurThreshold: number;
    vlmTemperature: number;
    vlmMaxTokens: number;
    hideUnnamedFacesByDefault: boolean;
    vlmEnabled: boolean;
    vlmVerificationThreshold?: number;
    autoAssignThreshold?: number;
    reviewThreshold?: number;
}

// Mirrors STRICT_SCORE_THRESHOLD_ACCEPT from ConfigService (electron-side constant)
const STRICT_ACCEPT_THRESHOLD = 0.75;
const DEFAULT_ACCEPT_THRESHOLD = 0.70;

interface AdvancedFaceConfig {
    detThreshStandard: number;
    detThreshMacro: number;
    minFaceSize: number;
    nmsIouThresh: number;
    nmsIoMinThresh: number;
    enableAreaBasedNMS: boolean;
    enableMacroLowRes: boolean;
    enableTTA: boolean;
    scoreThresholdAccept?: number;
    strictFalsePositiveMode?: boolean;
}

const SettingsModal: React.FC<SettingsModalProps> = ({ open, onOpenChange }) => {
    const { showAlert, showConfirm } = useAlert();
    const [loading, setLoading] = useState(true);
    const [downloaderOpen, setDownloaderOpen] = useState(false);
    const [settings, setSettings] = useState<AISettings>({
        faceDetectionThreshold: 0.6,
        faceSimilarityThreshold: 0.65,
        faceBlurThreshold: 20.0,
        vlmTemperature: 0.2,
        vlmMaxTokens: 100,
        hideUnnamedFacesByDefault: false,
        vlmEnabled: false
    });
    const [advancedSettings, setAdvancedSettings] = useState<AdvancedFaceConfig>({
        detThreshStandard: 0.65,
        detThreshMacro: 0.25,
        minFaceSize: 40,
        nmsIouThresh: 0.3,
        nmsIoMinThresh: 0.65,
        enableAreaBasedNMS: true,
        enableMacroLowRes: true,
        enableTTA: true,
        scoreThresholdAccept: DEFAULT_ACCEPT_THRESHOLD,
        strictFalsePositiveMode: false
    });
    const { pending: pendingVerifications, refresh: refreshPendingVerifications } = usePendingVerifications(open);

    useEffect(() => {
        if (open) {
            loadSettings();
        }
    }, [open]);

    const loadSettings = async () => {
        setLoading(true);
        try {
            // @ts-ignore
            const saved = await window.ipcRenderer.invoke('ai:getSettings');
            if (saved) setSettings(prevState => ({ ...prevState, ...saved }));
            // @ts-ignore
            const savedAdv = await window.ipcRenderer.invoke('ai:getAdvancedSettings');
            if (savedAdv) setAdvancedSettings(prevState => ({ ...prevState, ...savedAdv }));
        } catch (e) {
            console.error("Failed to load settings:", e);
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        try {
            setLoading(true);
            // @ts-ignore
            await window.ipcRenderer.invoke('ai:saveSettings', settings);
            // @ts-ignore
            await window.ipcRenderer.invoke('ai:saveAdvancedSettings', advancedSettings);
            onOpenChange(false);
        } catch (e) {
            console.error("Failed to save settings:", e);
            showAlert({
                title: 'Save Failed',
                description: 'Failed to save settings',
                variant: 'danger'
            });
        } finally {
            setLoading(false);
        }
    };

    const handleChange = (key: keyof AISettings, value: number) => {
        setSettings(prev => ({ ...prev, [key]: value }));
    };

    const handleAuditLowConfidence = async () => {
        try {
            // @ts-ignore
            const result = await window.ipcRenderer.invoke('face:auditLowConfidence');
            if (result.success) {
                showAlert({
                    title: 'Audit Started',
                    description: `Marked ${result.updated} low-confidence faces for background verification.`,
                    variant: 'primary'
                });
                refreshPendingVerifications();
            } else {
                throw new Error(result.error || 'Unknown error');
            }
        } catch (e) {
            showAlert({
                title: 'Audit Failed',
                description: `Failed to start audit: ${e}`,
                variant: 'danger'
            });
        }
    };

    const handleReset = () => {
        showConfirm({
            title: 'Reset AI Settings',
            description: 'Reset all AI settings to default values?',
            confirmLabel: 'Reset Defaults',
            onConfirm: () => {
                setSettings({
                    faceDetectionThreshold: 0.6,
                    faceSimilarityThreshold: 0.65,
                    faceBlurThreshold: 20.0,
                    vlmTemperature: 0.2,
                    vlmMaxTokens: 100,
                    hideUnnamedFacesByDefault: false,
                    vlmEnabled: false
                });
                setAdvancedSettings({
                    detThreshStandard: 0.65,
                    detThreshMacro: 0.25,
                    minFaceSize: 40,
                    nmsIouThresh: 0.3,
                    nmsIoMinThresh: 0.65,
                    enableAreaBasedNMS: true,
                    enableMacroLowRes: true,
                    enableTTA: true,
                    scoreThresholdAccept: DEFAULT_ACCEPT_THRESHOLD,
                    strictFalsePositiveMode: false
                });
            }
        });
    };

    return (
        <Dialog.Root open={open} onOpenChange={onOpenChange}>
            <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 bg-scrim backdrop-blur-sm z-50" />
                <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-lg bg-surface-0 border border-border p-0 rounded-lg shadow-xl z-50 overflow-hidden flex flex-col max-h-[90vh]">

                    {/* Header */}
                    <div className="px-6 py-4 border-b border-border flex justify-between items-center bg-surface-0">
                        <Dialog.Title className="text-xl font-bold text-text-primary">Settings</Dialog.Title>
                        <Dialog.Close asChild>
                            <button className="text-text-secondary hover:text-text-primary" aria-label="Close">
                                <Cross2Icon />
                            </button>
                        </Dialog.Close>
                    </div>

                    <Tabs.Root defaultValue="general" className="flex-1 flex flex-col min-h-0">
                        <div className="px-6 border-b border-border bg-surface-0/50">
                            <Tabs.List className="flex gap-6">
                                <TabTrigger value="general">General</TabTrigger>
                                <TabTrigger value="advanced">Advanced Face</TabTrigger>
                                <TabTrigger value="tagging">Tagging</TabTrigger>
                                <TabTrigger value="maintenance">Maintenance</TabTrigger>
                            </Tabs.List>
                        </div>

                        <div className="flex-1 overflow-y-auto p-6">
                            <Tabs.Content value="general" className="space-y-6 focus:outline-none">
                                <div className="space-y-6">
                                    <div className="flex items-center justify-between">
                                        <h3 className="text-lg font-semibold text-info">Detection & Recognition</h3>
                                        <button
                                            onClick={() => setDownloaderOpen(true)}
                                            className="flex items-center gap-2 px-3 py-1 bg-info/20 hover:bg-info/30 text-info rounded text-xs transition-colors font-medium border border-info/30"
                                        >
                                            <DownloadIcon className="w-3 h-3" />
                                            Manage Models
                                        </button>
                                    </div>

                                    <SettingSlider
                                        label="Face Detection Confidence"
                                        value={settings.faceDetectionThreshold}
                                        min={0.1} max={0.99} step={0.01}
                                        onChange={(v) => handleChange('faceDetectionThreshold', v)}
                                        tooltip="Minimum confidence score (0.0 - 1.0) to detect a face. Higher values reduce false positives (like trees seeing valid faces) but might miss difficult faces."
                                    />

                                    <SettingSlider
                                        label="Face Match Distance"
                                        value={settings.faceSimilarityThreshold || 0.65}
                                        min={0.3} max={1.0} step={0.01}
                                        onChange={(v) => handleChange('faceSimilarityThreshold', v)}
                                        tooltip="Largest distance (0.30 - 1.00) at which a face still matches a known person. This is a distance, so LOWER values are stricter and higher values are looser. Used when unassigned faces are re-checked and when a single face is matched without its own setting. Scans use the two thresholds below. Default: 0.65."
                                    />

                                    <SettingSlider
                                        label="Blur Rejection Threshold"
                                        value={settings.faceBlurThreshold}
                                        min={0} max={100} step={1}
                                        onChange={(v) => handleChange('faceBlurThreshold', v)}
                                        tooltip="Faces below this sharpness score will be IGNORED during scanning. Use this to prevent blurry faces from cluttering your People list. Typical blurry photos are < 20."
                                    />

                                    <div className="flex items-center justify-between p-4 bg-surface-1/50 rounded-lg border border-border/50">
                                        <div className="flex flex-col gap-1">
                                            <div className="flex items-center gap-2">
                                                <label className="text-sm font-medium text-text-primary">Hide Unnamed Faces</label>
                                                <InfoTooltip text="If enabled, face bounding boxes on photos will only show for people you have already named. You can still toggle this manually in the photo viewer." />
                                            </div>
                                            <p className="text-xs text-text-tertiary">Hide anonymous face crops by default in the photo detail view.</p>
                                        </div>
                                        <Switch.Root
                                            checked={settings.hideUnnamedFacesByDefault}
                                            onCheckedChange={(checked) => setSettings(prev => ({ ...prev, hideUnnamedFacesByDefault: checked }))}
                                            className="w-10 h-5 bg-surface-3 rounded-full relative data-[state=checked]:bg-accent transition-colors flex-shrink-0"
                                        >
                                            <Switch.Thumb className="block w-4 h-4 bg-text-primary rounded-full shadow transition-transform translate-x-0.5 data-[state=checked]:translate-x-[22px]" />
                                        </Switch.Root>
                                    </div>

                                    {/* Smart Tiering Section */}
                                    <div className="pt-4 border-t border-border">
                                        <h3 className="text-lg font-semibold text-warning mb-2">Face Matching Thresholds</h3>
                                        <p className="text-xs text-text-tertiary mb-4">
                                            Controls how strict face matching is during scanning. <strong>Lower values = stricter matching</strong> (fewer but more confident matches). Changes apply to future scans.
                                        </p>

                                        <SettingSlider
                                            label="Auto-Assign (High Confidence)"
                                            value={settings.autoAssignThreshold || 0.70}
                                            min={0.4} max={1.0} step={0.01}
                                            onChange={(v) => handleChange('autoAssignThreshold', v)}
                                            tooltip="Confidence threshold (0.40 - 1.00) for auto-assigning faces. Lower values (e.g. 0.6) = stricter matching (fewer assigns, higher accuracy). Higher values = looser matching. Default: 0.70"
                                        />

                                        <div className="mt-4">
                                            <SettingSlider
                                                label="Review Tier Cutoff"
                                                value={settings.reviewThreshold || 0.90}
                                                min={0.6} max={1.2} step={0.01}
                                                onChange={(v) => handleChange('reviewThreshold', v)}
                                                tooltip="Confidence threshold (0.60 - 1.20) for showing 'Review' suggestions. Faces distinct from Auto-Assign but better than this will appear in 'Needs Review'. Default: 0.90"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </Tabs.Content>

                            <Tabs.Content value="advanced" className="space-y-6 focus:outline-none">
                                <div className="space-y-6">
                                    <div className="p-3 bg-danger/20 border border-danger/20 rounded text-sm text-danger">
                                        <strong>Warning:</strong> These settings affect how the AI detects faces. Changing them may cause missed faces or false positives (seeing faces in trees). Valid ONLY for new scans.
                                    </div>

                                    <h3 className="text-lg font-semibold text-accent">Detection Sensitivity</h3>

                                    <SettingSlider
                                        label="Standard Mode Sensitivity"
                                        value={advancedSettings.detThreshStandard}
                                        min={0.1} max={0.99} step={0.01}
                                        onChange={(v) => setAdvancedSettings(prev => ({ ...prev, detThreshStandard: v }))}
                                        tooltip="Confidence threshold (0.10 - 0.99). Higher values reduce false positives (seeing faces where there are none) but might miss real faces. Lower values find more faces but risk false positives. Default: 0.65"
                                    />

                                    <SettingSlider
                                        label="Macro Mode Sensitivity"
                                        value={advancedSettings.detThreshMacro}
                                        min={0.05} max={0.80} step={0.01}
                                        onChange={(v) => setAdvancedSettings(prev => ({ ...prev, detThreshMacro: v }))}
                                        tooltip="Confidence threshold for Macro mode (0.05 - 0.80). Lower values (e.g. 0.25) help find sleeping/closed-eye faces, but significantly increase ghost faces (false positives). Default: 0.25"
                                    />

                                    <div className="pt-4 border-t border-border">
                                        <h3 className="text-lg font-semibold text-accent mb-4">Filtering & Logic</h3>

                                        <SettingSlider
                                            label="Minimum Face Size (px)"
                                            value={advancedSettings.minFaceSize}
                                            min={10} max={200} step={1}
                                            onChange={(v) => setAdvancedSettings(prev => ({ ...prev, minFaceSize: v }))}
                                            tooltip="Minimum Face Size in pixels (10 - 200). Faces smaller than this will be ignored. Increasing this speeds up scanning and reduces noise. Default: 40px"
                                        />

                                        <SettingSlider
                                            label="Overlap Threshold (NMS)"
                                            value={advancedSettings.nmsIouThresh}
                                            min={0.1} max={0.9} step={0.01}
                                            onChange={(v) => setAdvancedSettings(prev => ({ ...prev, nmsIouThresh: v }))}
                                            tooltip="Overlap Threshold (0.10 - 0.90). Determines how much two faces can overlap. Lower values (e.g. 0.3) merge overlapping boxes more aggressively (fewer duplicates). Higher values allow faces to be closer together. Default: 0.30"
                                        />

                                        <div className="flex items-center justify-between p-3 mt-4 bg-surface-1/50 rounded-lg border border-border/50">
                                            <div className="flex flex-col gap-1">
                                                <div className="flex items-center gap-2">
                                                    <label className="text-sm font-medium text-text-primary">Deep Composition Scan</label>
                                                    <InfoTooltip text="In Macro Mode, adds an extra scan pass at 160px resolution. Essential for detecting very large faces that fill the entire frame, but adds processing time." />
                                                </div>
                                            </div>
                                            <Switch.Root
                                                checked={advancedSettings.enableMacroLowRes}
                                                onCheckedChange={(checked) => setAdvancedSettings(prev => ({ ...prev, enableMacroLowRes: checked }))}
                                                className="w-10 h-5 bg-surface-3 rounded-full relative data-[state=checked]:bg-accent transition-colors flex-shrink-0"
                                            >
                                                <Switch.Thumb className="block w-4 h-4 bg-text-primary rounded-full shadow transition-transform translate-x-0.5 data-[state=checked]:translate-x-[22px]" />
                                            </Switch.Root>
                                        </div>

                                        <div className="flex items-center justify-between p-3 mt-2 bg-surface-1/50 rounded-lg border border-border/50">
                                            <div className="flex flex-col gap-1">
                                                <div className="flex items-center gap-2">
                                                    <label className="text-sm font-medium text-text-primary">Rotation Augmentation (TTA)</label>
                                                    <InfoTooltip text="Test Time Augmentation. In Macro Mode, rotates the image 90, 180, and 270 degrees to find sideways or upside-down faces. Significantly increases scan time." />
                                                </div>
                                            </div>
                                            <Switch.Root
                                                checked={advancedSettings.enableTTA}
                                                onCheckedChange={(checked) => setAdvancedSettings(prev => ({ ...prev, enableTTA: checked }))}
                                                className="w-10 h-5 bg-surface-3 rounded-full relative data-[state=checked]:bg-accent transition-colors flex-shrink-0"
                                            >
                                                <Switch.Thumb className="block w-4 h-4 bg-text-primary rounded-full shadow transition-transform translate-x-0.5 data-[state=checked]:translate-x-[22px]" />
                                            </Switch.Root>
                                        </div>

                                        {/* [Phase 104] Strict False Positive Mode */}
                                        <div className="pt-4 border-t border-border">
                                            <h3 className="text-lg font-semibold text-warning mb-2">False Positive Reduction</h3>
                                            <p className="text-xs text-text-tertiary mb-4">
                                                Raises the auto-accept threshold (0.70 → 0.75) and requires a frontal-face anchor for clustering. Reduces cartoon and object false positives at the cost of occasionally missing low-confidence real faces.
                                            </p>
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <label className="text-sm font-medium text-text-primary">Strict False Positive Mode</label>
                                                    <InfoTooltip text="When enabled: detection score threshold raised to 0.75, and clustering requires at least one frontal face per group. Off by default. Re-scan your library after changing this setting." />
                                                </div>
                                                <Switch.Root
                                                    checked={advancedSettings.strictFalsePositiveMode ?? false}
                                                    onCheckedChange={(checked) => setAdvancedSettings(prev => ({
                                                        ...prev,
                                                        strictFalsePositiveMode: checked,
                                                        scoreThresholdAccept: checked ? STRICT_ACCEPT_THRESHOLD : DEFAULT_ACCEPT_THRESHOLD
                                                    }))}
                                                    className="w-10 h-5 bg-surface-3 rounded-full relative data-[state=checked]:bg-warning transition-colors flex-shrink-0"
                                                >
                                                    <Switch.Thumb className="block w-4 h-4 bg-text-primary rounded-full shadow transition-transform translate-x-0.5 data-[state=checked]:translate-x-[22px]" />
                                                </Switch.Root>
                                            </div>
                                        </div>

                                        {/* [Phase 57] VLM Verification Threshold */}
                                        <div className="pt-4 border-t border-border">
                                            <h3 className="text-lg font-semibold text-success mb-2">VLM Verification</h3>
                                            <p className="text-xs text-text-tertiary mb-4">
                                                Faces with detection scores below this threshold are marked as 'suspect' and checked by the vision model. Those it answers "not a face" for are suggested to you; none is ignored by the check.
                                            </p>

                                            <SettingSlider
                                                label="VLM Verification Threshold"
                                                value={settings.vlmVerificationThreshold || 0.65}
                                                min={0.3} max={0.8} step={0.01}
                                                onChange={(v) => handleChange('vlmVerificationThreshold', v)}
                                                tooltip="Detection score threshold (0.30 - 0.80). Faces below this score are verified by VLM. Lower values = more verification (slower but more accurate). Higher values = faster scans but may miss false positives. Default: 0.65"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </Tabs.Content>

                            <Tabs.Content value="tagging" className="space-y-6 focus:outline-none">
                                <div className="space-y-6">
                                    <div className="p-3 bg-info/20 border border-info/20 rounded text-sm text-info">
                                        To enable/disable <strong>Smart Tags</strong>, use the main <strong>AI Performance Profile</strong> settings.
                                    </div>

                                    <div className="space-y-6">
                                        <SettingSlider
                                            label="Creativity (Temperature)"
                                            value={settings.vlmTemperature}
                                            min={0.0} max={1.5} step={0.1}
                                            onChange={(v) => handleChange('vlmTemperature', v)}
                                            tooltip="Controls randomness in tag generation. Lower (0.1) is more factual/deterministic. Higher (0.8+) is more creative but can hallucinate."
                                        />

                                        <div className="flex flex-col space-y-2">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <label className="text-sm font-medium text-text-secondary">Max Tagging Tokens</label>
                                                    <InfoTooltip text="Maximum length of the generated description/tags. 100 is usually enough for concise tags." />
                                                </div>
                                                <span className="text-xs text-info font-mono bg-info/30 px-2 py-0.5 rounded border border-info/20">{settings.vlmMaxTokens}</span>
                                            </div>
                                            <input
                                                type="number"
                                                className="bg-surface-1 border border-border-strong rounded px-2 py-1 text-text-primary text-sm w-full focus:outline-none focus:border-accent"
                                                value={settings.vlmMaxTokens}
                                                onChange={(e) => handleChange('vlmMaxTokens', parseInt(e.target.value))}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </Tabs.Content>

                            <Tabs.Content value="maintenance" className="space-y-6 focus:outline-none">
                                <div className="space-y-4">
                                    <h3 className="text-lg font-semibold text-warning">Troubleshooting</h3>

                                    <div className="grid grid-cols-2 gap-3">
                                        <button
                                            onClick={async () => {
                                                // @ts-ignore
                                                const path = await window.ipcRenderer.invoke('os:getLogPath');
                                                // @ts-ignore
                                                window.ipcRenderer.invoke('os:showInFolder', path);
                                            }}
                                            className="flex flex-col items-center justify-center gap-2 p-4 bg-surface-1 border border-border rounded hover:bg-surface-3 transition-colors group"
                                        >
                                            <span className="text-sm font-semibold text-text-secondary group-hover:text-text-primary">View Logs</span>
                                            <span className="text-xs text-text-tertiary">Open Log Folder</span>
                                        </button>

                                        <button
                                            onClick={async () => {
                                                // @ts-ignore
                                                const path = await window.ipcRenderer.invoke('settings:getLibraryPath');
                                                // @ts-ignore
                                                window.ipcRenderer.invoke('os:openFolder', path);
                                            }}
                                            className="flex flex-col items-center justify-center gap-2 p-4 bg-surface-1 border border-border rounded hover:bg-surface-3 transition-colors group"
                                        >
                                            <span className="text-sm font-semibold text-text-secondary group-hover:text-text-primary">Open App Data</span>
                                            <span className="text-xs text-text-tertiary">Database & Assets</span>
                                        </button>
                                    </div>

                                    {/* [Phase 56] VLM Verification Status */}
                                    <div className="border-t border-border pt-6 mt-2">
                                        <h3 className="text-lg font-semibold text-accent mb-3">Face Verification</h3>

                                        <div className="p-4 bg-surface-1/50 rounded-lg border border-border/50 space-y-3">
                                            <div className="flex items-center justify-between">
                                                <div className="flex flex-col gap-1">
                                                    <span className="text-sm font-medium text-text-primary">Pending Verifications</span>
                                                    <span className="text-xs text-text-tertiary">Low-confidence faces awaiting VLM verification</span>
                                                </div>
                                                <span className={`text-lg font-bold ${pendingVerifications > 0 ? 'text-warning' : 'text-success'}`}>
                                                    {pendingVerifications}
                                                </span>
                                            </div>

                                            <button
                                                onClick={handleAuditLowConfidence}
                                                className="w-full px-4 py-2 bg-accent-subtle border border-accent/30 hover:bg-accent-subtle hover:border-accent/50 rounded text-sm transition-all text-accent font-medium"
                                            >
                                                Audit Low Confidence Faces
                                            </button>

                                            <p className="text-xs text-text-tertiary leading-relaxed">
                                                This will mark all existing faces with detection score &lt; 0.45 as "suspect" for background VLM verification.
                                                Those the background check answers "not a face" for are listed under People &gt; Edge Cases &gt; Not a Face? &gt; Background check for you to decide.
                                            </p>
                                        </div>
                                    </div>

                                    <div className="border-t border-border pt-6 mt-2">
                                        <button
                                            onClick={handleReset}
                                            className="w-full px-4 py-3 bg-surface-1 border border-border-strong hover:bg-danger/30 hover:border-danger hover:text-danger rounded text-sm transition-all text-text-secondary"
                                        >
                                            Reset All Settings to Defaults
                                        </button>
                                    </div>
                                </div>
                            </Tabs.Content>
                        </div>
                    </Tabs.Root>

                    {/* Footer */}
                    <div className="p-6 border-t border-border bg-surface-0 flex justify-end gap-3">
                        <button
                            onClick={() => onOpenChange(false)}
                            className="px-4 py-2 bg-surface-1 hover:bg-surface-3 rounded text-sm transition-colors text-text-primary"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleSave}
                            className="px-6 py-2 bg-info hover:bg-info/90 rounded text-sm font-medium transition-colors text-surface-0"
                        >
                            {loading ? 'Saving...' : 'Save Changes'}
                        </button>
                    </div>

                    <ModelDownloader open={downloaderOpen} onOpenChange={setDownloaderOpen} />
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    );
};

const TabTrigger: React.FC<{ value: string, children: React.ReactNode }> = ({ value, children }) => (
    <Tabs.Trigger
        value={value}
        className="px-1 py-3 text-sm font-medium text-text-secondary hover:text-text-primary border-b-2 border-transparent data-[state=active]:text-info data-[state=active]:border-info transition-all outline-none"
    >
        {children}
    </Tabs.Trigger>
);

const SettingSlider: React.FC<{
    label: string;
    value: number;
    min: number;
    max: number;
    step: number;
    onChange: (val: number) => void;
    tooltip: string;
}> = ({ label, value, min, max, step, onChange, tooltip }) => {
    // Defensive fallback: a caller passing an undefined/NaN value (e.g. a
    // setting missing from a persisted config) must not crash the whole
    // settings screen — fall back to the slider's minimum instead.
    const safeValue = typeof value === 'number' && !Number.isNaN(value) ? value : min;
    return (
        <div className="flex flex-col space-y-3">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <label className="text-sm font-medium text-text-secondary">{label}</label>
                    <InfoTooltip text={tooltip} />
                </div>
                <span className="text-xs text-info font-mono bg-info/30 px-2 py-0.5 rounded border border-info/20">
                    {step % 1 === 0 ? safeValue.toFixed(0) : safeValue.toFixed(2)}
                </span>
            </div>

            <Slider.Root
                className="relative flex items-center select-none touch-none w-full h-5"
                value={[safeValue]}
                max={max}
                min={min}
                step={step}
                onValueChange={(vals) => onChange(vals[0])}
            >
                <Slider.Track className="bg-surface-2 relative grow rounded-full h-[3px]">
                    <Slider.Range className="absolute bg-info rounded-full h-full" />
                </Slider.Track>
                <Slider.Thumb
                    className="block w-5 h-5 bg-text-primary shadow-lg rounded-[10px] hover:bg-info focus:outline-none focus:ring-2 focus:ring-info transition-transform hover:scale-110"
                    aria-label={label}
                />
            </Slider.Root>
        </div>
    )
}

const InfoTooltip: React.FC<{ text: string }> = ({ text }) => (
    <Tooltip.Provider delayDuration={200}>
        <Tooltip.Root>
            <Tooltip.Trigger asChild>
                <button className="text-text-tertiary hover:text-info cursor-help">
                    <InfoCircledIcon />
                </button>
            </Tooltip.Trigger>
            <Tooltip.Portal>
                <Tooltip.Content
                    className="select-none rounded bg-surface-1 px-3 py-2 text-xs leading-none text-text-primary shadow-md border border-border max-w-xs z-[60]"
                    sideOffset={5}
                >
                    {text}
                    <Tooltip.Arrow className="fill-surface-1" />
                </Tooltip.Content>
            </Tooltip.Portal>
        </Tooltip.Root>
    </Tooltip.Provider>
);

export default SettingsModal;
