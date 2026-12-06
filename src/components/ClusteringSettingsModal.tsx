
import React, { useState, useEffect } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as Slider from '@radix-ui/react-slider';
import { Cross2Icon, UpdateIcon } from '@radix-ui/react-icons';

interface ClusteringSettingsModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onRecluster: (options: { threshold: number, min_samples: number, excludeBackground?: boolean, groupBySuggestion?: boolean, max_spread?: number }) => void;
}

const ClusteringSettingsModal: React.FC<ClusteringSettingsModalProps> = ({ open, onOpenChange, onRecluster }) => {
    const [threshold, setThreshold] = useState(0.65);
    const [maxSpread, setMaxSpread] = useState(0.75);
    const [excludeBackground, setExcludeBackground] = useState(false);
    const [groupBySuggestion, setGroupBySuggestion] = useState(false);
    const [loading, setLoading] = useState(false);
    const [rebuildStatus, setRebuildStatus] = useState<{ type: 'success' | 'error', message: string } | null>(null);

    // Initial load: Prefer LocalStorage (Last used), else Global
    useEffect(() => {
        if (open) {
            const saved = localStorage.getItem('regroupThreshold');
            if (saved) {
                setThreshold(parseFloat(saved));
            } else {
                // @ts-ignore
                window.ipcRenderer.invoke('ai:getSettings').then((s: any) => {
                    if (s && s.faceSimilarityThreshold) {
                        setThreshold(s.faceSimilarityThreshold);
                    }
                });
            }
            // Load advanced settings
            setExcludeBackground(localStorage.getItem('excludeBackground') === 'true');
            setGroupBySuggestion(localStorage.getItem('groupBySuggestion') === 'true');
            const savedSpread = localStorage.getItem('maxSpread');
            if (savedSpread) setMaxSpread(parseFloat(savedSpread));
        }
    }, [open]);

    const handleApply = async () => {
        setLoading(true);
        // Persist preferences
        localStorage.setItem('regroupThreshold', threshold.toString());
        localStorage.setItem('excludeBackground', excludeBackground.toString());
        localStorage.setItem('groupBySuggestion', groupBySuggestion.toString());
        localStorage.setItem('maxSpread', maxSpread.toString());

        // Call parent recluster logic with new options
        await onRecluster({ threshold, min_samples: 2, excludeBackground, groupBySuggestion, max_spread: maxSpread });
        setLoading(false);
        onOpenChange(false);
    };

    return (
        <Dialog.Root open={open} onOpenChange={onOpenChange}>
            <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 bg-scrim backdrop-blur-sm z-50 animate-fade-in" />
                <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] bg-surface-0 border border-border p-6 rounded-lg shadow-xl z-50 flex flex-col animate-scale-in">
                    <Dialog.Title className="text-xl font-bold text-text-primary mb-2">Clustering Settings</Dialog.Title>
                    <Dialog.Description className="text-sm text-text-secondary mb-6">
                        Adjust how strict the AI is when grouping faces.
                    </Dialog.Description>

                    <div className="space-y-6">
                        <div className="space-y-3">
                            <div className="flex justify-between items-center">
                                <label className="text-sm font-medium text-text-secondary">Similarity Threshold</label>
                                <span className="text-xs font-mono bg-surface-1 px-2 py-1 rounded text-accent">{threshold.toFixed(2)}</span>
                            </div>
                            <Slider.Root
                                className="relative flex items-center select-none touch-none w-full h-5"
                                value={[threshold]}
                                max={0.95}
                                min={0.4}
                                step={0.01}
                                onValueChange={(v) => setThreshold(v[0])}
                            >
                                <Slider.Track className="bg-surface-2 relative grow rounded-full h-[3px]">
                                    <Slider.Range className="absolute bg-accent rounded-full h-full" />
                                </Slider.Track>
                                <Slider.Thumb className="block w-4 h-4 bg-text-primary rounded-full shadow hover:bg-accent-subtle focus:outline-none focus:ring-2 focus:ring-accent/50" />
                            </Slider.Root>
                            <div className="flex justify-between text-[10px] text-text-tertiary uppercase tracking-wider font-semibold">
                                <span>Loose (More Groups)</span>
                                <span>Strict (Fewer Groups)</span>
                            </div>
                        </div>

                        {/* Cluster Purity (Max Spread) */}
                        <div className="space-y-3">
                            <div className="flex justify-between items-center">
                                <label className="text-sm font-medium text-text-secondary">Cluster Purity</label>
                                <span className="text-xs font-mono bg-surface-1 px-2 py-1 rounded text-accent">{maxSpread.toFixed(2)}</span>
                            </div>
                            <Slider.Root
                                className="relative flex items-center select-none touch-none w-full h-5"
                                value={[maxSpread]}
                                max={1.0}
                                min={0.4}
                                step={0.05}
                                onValueChange={(v) => setMaxSpread(v[0])}
                            >
                                <Slider.Track className="bg-surface-2 relative grow rounded-full h-[3px]">
                                    <Slider.Range className="absolute bg-accent rounded-full h-full" />
                                </Slider.Track>
                                <Slider.Thumb className="block w-4 h-4 bg-text-primary rounded-full shadow hover:bg-accent-subtle focus:outline-none focus:ring-2 focus:ring-accent/50" />
                            </Slider.Root>
                            <div className="flex justify-between text-[10px] text-text-tertiary uppercase tracking-wider font-semibold">
                                <span>Strict (Purer Groups)</span>
                                <span>Loose (Larger Groups)</span>
                            </div>
                            <p className="text-[10px] text-text-tertiary">Breaks up chain-linked clusters where members are too spread out to be the same person</p>
                        </div>

                        {/* Advanced Options */}
                        <div className="pt-4 border-t border-border space-y-3">
                            <h4 className="text-sm font-medium text-text-secondary mb-2">Advanced Options</h4>

                            {/* Exclude Background Noise */}
                            <label className="flex items-center gap-3 cursor-pointer group">
                                <input
                                    type="checkbox"
                                    checked={excludeBackground}
                                    onChange={(e) => setExcludeBackground(e.target.checked)}
                                    className="w-4 h-4 rounded border-border-strong bg-surface-1 text-accent focus:ring-accent/50"
                                />
                                <div>
                                    <span className="text-sm text-text-secondary group-hover:text-text-primary transition-colors">Exclude Background Noise</span>
                                    <p className="text-[10px] text-text-tertiary">Skip faces that appear infrequently and don't match anyone</p>
                                </div>
                            </label>

                            {/* Group by AI Suggestion */}
                            <label className="flex items-center gap-3 cursor-pointer group">
                                <input
                                    type="checkbox"
                                    checked={groupBySuggestion}
                                    onChange={(e) => setGroupBySuggestion(e.target.checked)}
                                    className="w-4 h-4 rounded border-border-strong bg-surface-1 text-accent focus:ring-accent/50"
                                />
                                <div>
                                    <span className="text-sm text-text-secondary group-hover:text-text-primary transition-colors">Group by AI Suggestion</span>
                                    <p className="text-[10px] text-text-tertiary">Merge clusters that suggest the same named person</p>
                                </div>
                            </label>
                        </div>

                        <div className="bg-accent-subtle border border-accent/20 rounded p-4 text-xs text-accent">
                            <strong>Note:</strong> Re-clustering will regroup ALL unnamed faces currently in the view. It does not affect faces you have already named.
                        </div>

                        <div className="pt-4 border-t border-border">
                            <h4 className="text-sm font-medium text-text-secondary mb-2">Troubleshooting</h4>

                            {rebuildStatus && (
                                <div className={`mb-3 p-3 rounded text-xs border ${rebuildStatus.type === 'success' ? 'bg-success/20 border-success/50 text-success' : 'bg-danger/20 border-danger/50 text-danger'
                                    }`}>
                                    {rebuildStatus.message}
                                </div>
                            )}

                            <button
                                onClick={async () => {
                                    setLoading(true);
                                    setRebuildStatus(null);
                                    try {
                                        // @ts-ignore
                                        const res = await window.ipcRenderer.invoke('ai:rebuildIndex');
                                        // PythonProvider usually returns raw result from Python script or wrapped.
                                        // rebuild_index returns index.ntotal (number).
                                        // But sendRequest might wrap it. 
                                        // If res is object with 'count', use that.
                                        const count = (typeof res === 'number') ? res : (res.count || res.ntotal || 0);

                                        if (res && (count > 0 || res.success)) {
                                            setRebuildStatus({ type: 'success', message: `Index Rebuilt Successfully. Count: ${count}` });
                                        } else {
                                            setRebuildStatus({ type: 'error', message: 'Index Rebuild Failed or Empty.' });
                                        }
                                    } catch (e) {
                                        setRebuildStatus({ type: 'error', message: 'Error: ' + e });
                                    } finally {
                                        setLoading(false);
                                    }
                                }}
                                disabled={loading}
                                className="w-full px-4 py-2 bg-danger/10 hover:bg-danger/20 border border-danger/30 text-danger rounded text-xs font-medium transition-colors flex items-center justify-center gap-2"
                            >
                                {loading && <div className="animate-spin h-3 w-3 border-2 border-current border-t-transparent rounded-full" />}
                                Rebuild Face Search Index
                            </button>
                            <p className="text-[10px] text-text-tertiary mt-1 text-center">Use this if search returns 0 matches incorrectly.</p>
                        </div>
                    </div>

                    <div className="mt-8 flex justify-end gap-3">
                        <button
                            onClick={() => onOpenChange(false)}
                            className="px-4 py-2 bg-surface-1 hover:bg-surface-3 text-text-secondary rounded text-sm font-medium transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleApply}
                            disabled={loading}
                            className="px-4 py-2 bg-accent hover:bg-accent-hover text-accent-contrast rounded text-sm font-medium transition-colors flex items-center gap-2 shadow-lg shadow-accent/20"
                        >
                            {loading ? <div className="animate-spin h-3 w-3 border-2 border-accent-contrast/30 border-t-accent-contrast rounded-full" /> : <UpdateIcon />}
                            Run Re-Cluster
                        </button>
                    </div>

                    <Dialog.Close asChild>
                        <button className="absolute top-4 right-4 text-text-secondary hover:text-text-primary transition-colors">
                            <Cross2Icon />
                        </button>
                    </Dialog.Close>
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    );
};

export default ClusteringSettingsModal;
