import React, { useState, useEffect, useRef } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Cross2Icon } from '@radix-ui/react-icons';

interface FaceDebugModalProps {
    isOpen: boolean;
    onClose: () => void;
    faceIds: number[];
}

interface Comparison {
    face1: number;
    face2: number;
    similarity: number;
    distance: number;
}

const FaceDebugModal: React.FC<FaceDebugModalProps> = ({ isOpen, onClose, faceIds }) => {
    const [loading, setLoading] = useState(false);
    const [comparisons, setComparisons] = useState<Comparison[]>([]);
    const [indexStatus, setIndexStatus] = useState<any>(null);
    const [clusterDebug, setClusterDebug] = useState<any>(null);
    const [suggestions, setSuggestions] = useState<any[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [threshold, setThreshold] = useState(0.5);
    const [loadingSuggestions, setLoadingSuggestions] = useState(false);

    // Ref to prevent concurrent calls
    const isLoadingRef = useRef(false);

    // Stable key for face IDs to prevent re-fetching on reference change
    const faceIdsKey = [...faceIds].sort().join(',');

    useEffect(() => {
        if (isOpen && faceIds.length > 0 && !isLoadingRef.current) {
            loadData();
        }
    }, [isOpen, faceIdsKey]);

    const loadData = async () => {
        if (isLoadingRef.current) return;
        isLoadingRef.current = true;

        setLoading(true);
        setError(null);
        setSuggestions([]);
        setClusterDebug(null);

        try {
            // Get saved threshold first
            const saved = localStorage.getItem('regroupThreshold');
            if (saved) setThreshold(parseFloat(saved));

            // Get similarity comparisons (fast - local calculation in Electron)
            if (faceIds.length >= 2) {
                // @ts-ignore
                const compareResult = await window.ipcRenderer.invoke('ai:compareFaces', { faceIds });
                if (compareResult.success) {
                    setComparisons(compareResult.comparisons || []);
                }
            }

            // Skip index status on reload - it's slow and not essential
            // Only load it if we don't have it yet
            if (!indexStatus) {
                try {
                    // @ts-ignore
                    const statusResult = await window.ipcRenderer.invoke('ai:getIndexStatus');
                    if (statusResult.status) {
                        setIndexStatus(statusResult.status);
                    }
                } catch {
                    // Ignore index status errors
                }
            }
        } catch (e) {
            setError(String(e));
        } finally {
            setLoading(false);
            isLoadingRef.current = false;
        }
    };

    const [hasSearched, setHasSearched] = useState(false);

    // Separate function for loading suggestions - user clicks button
    const loadSuggestions = async () => {
        if (loadingSuggestions || faceIds.length === 0) return;

        setLoadingSuggestions(true);
        setHasSearched(false);
        try {
            const saved = localStorage.getItem('regroupThreshold');
            console.log('[FaceDebug] Checking suggestions for faces:', faceIds);

            // @ts-ignore
            const matchResult = await window.ipcRenderer.invoke('face:findPotentialMatches', {
                faceIds,
                threshold: parseFloat(saved || '0.5')
            });

            console.log('[FaceDebug] Match result:', matchResult);

            if (matchResult.success && matchResult.matches) {
                setSuggestions(matchResult.matches);
            }
            setHasSearched(true);
        } catch (matchError) {
            console.warn('[FaceDebug] Suggestion lookup failed:', matchError);
            setError('Suggestion lookup failed: ' + String(matchError));
        } finally {
            setLoadingSuggestions(false);
        }
    };

    const runDebugCluster = async () => {
        setLoading(true);
        setClusterDebug(null);
        try {
            // @ts-ignore
            const result = await window.ipcRenderer.invoke('ai:debugCluster', { threshold });
            if (result.debug_info) {
                setClusterDebug(result.debug_info);
            } else if (result.error) {
                setError(result.error);
            }
        } catch (e) {
            setError(String(e));
        } finally {
            setLoading(false);
        }
    };

    const eps = 1 - threshold; // DBSCAN distance threshold

    // Find cluster membership for selected faces
    const getClusterForFace = (faceId: number): number | null => {
        if (!clusterDebug?.face_clusters) return null;
        const cluster = clusterDebug.face_clusters[faceId];
        return cluster === undefined ? null : cluster;
    };

    return (
        <Dialog.Root open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 bg-scrim backdrop-blur-sm z-50" />
                <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] max-h-[80vh] bg-surface-0 border border-border p-6 rounded-xl shadow-xl z-50 overflow-y-auto">
                    <Dialog.Title className="text-xl font-bold text-text-primary mb-1 flex items-center gap-2">
                        🔬 Face Debug Info
                        <span className="text-xs bg-warning/20 text-warning px-2 py-0.5 rounded">DEV ONLY</span>
                    </Dialog.Title>
                    <Dialog.Description className="text-sm text-text-secondary mb-4">
                        Analyzing {faceIds.length} selected face(s)
                    </Dialog.Description>

                    {loading && (
                        <div className="flex items-center justify-center py-8">
                            <div className="animate-spin h-8 w-8 border-2 border-accent border-t-transparent rounded-full" />
                        </div>
                    )}

                    {error && (
                        <div className="bg-danger/20 border border-danger/50 p-3 rounded text-danger text-sm mb-4">
                            {error}
                        </div>
                    )}

                    {!loading && !error && (
                        <div className="space-y-6">
                            {/* Current Settings */}
                            <div className="bg-surface-1/50 p-4 rounded-lg">
                                <h4 className="text-sm font-medium text-text-secondary mb-2">Current Settings</h4>
                                <div className="grid grid-cols-2 gap-2 text-sm">
                                    <div className="text-text-secondary">Similarity Threshold:</div>
                                    <div className="text-text-primary font-mono">{threshold.toFixed(2)}</div>
                                    <div className="text-text-secondary">DBSCAN eps (distance):</div>
                                    <div className="text-text-primary font-mono">{eps.toFixed(2)}</div>
                                </div>
                            </div>

                            {/* Named Person Suggestions */}
                            {suggestions.length > 0 && (
                                <div className="bg-success/20 border border-success/30 p-4 rounded-lg">
                                    <h4 className="text-sm font-medium text-success mb-2">🎯 Named Person Matches (Top 5 Closest)</h4>
                                    <div className="space-y-2">
                                        {suggestions
                                            .filter(s => s.match)
                                            .sort((a, b) => (b.match?.similarity || 0) - (a.match?.similarity || 0))
                                            .slice(0, 5)
                                            .map((s, i) => {
                                                const distance = 1 - (s.match?.similarity || 0);
                                                return (
                                                    <div key={i} className="flex items-center justify-between bg-surface-1/50 p-2 rounded text-sm">
                                                        <span className="font-mono text-text-secondary">Face #{s.faceId}</span>
                                                        <div className="flex items-center gap-3">
                                                            <span className="text-success font-medium">
                                                                → {s.match?.personName || 'Unknown'}
                                                            </span>
                                                            <span className="text-xs font-mono">
                                                                <span className="text-text-secondary">sim:</span>
                                                                <span className="text-success ml-1">{((s.match?.similarity || 0) * 100).toFixed(1)}%</span>
                                                                <span className="text-text-secondary ml-2">dist:</span>
                                                                <span className={`ml-1 ${distance <= eps ? 'text-success' : 'text-danger'}`}>
                                                                    {distance.toFixed(3)}
                                                                </span>
                                                            </span>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                    </div>
                                    <p className="text-xs text-success/60 mt-2">
                                        Top matches sorted by similarity. Distance ≤ {eps.toFixed(2)} (green) means within grouping threshold.
                                    </p>
                                </div>
                            )}

                            {suggestions.length === 0 && faceIds.length > 0 && (
                                <div className="bg-surface-1/30 border border-border p-3 rounded flex items-center justify-between">
                                    <span className="text-xs text-text-secondary">
                                        Check if selected faces match named persons in your database
                                    </span>
                                    <button
                                        onClick={loadSuggestions}
                                        disabled={loadingSuggestions}
                                        className="px-3 py-1.5 bg-success/20 hover:bg-success/30 text-success border border-success/30 rounded text-xs transition-colors disabled:opacity-50"
                                    >
                                        {loadingSuggestions ? 'Checking...' : 'Check Named Persons'}
                                    </button>
                                </div>
                            )}

                            {/* Pairwise Comparisons */}
                            {comparisons.length > 0 && (
                                <div>
                                    <h4 className="text-sm font-medium text-text-secondary mb-2">Pairwise Comparisons</h4>
                                    <div className="bg-surface-1/30 rounded-lg overflow-hidden">
                                        <table className="w-full text-sm">
                                            <thead className="bg-surface-1">
                                                <tr>
                                                    <th className="px-3 py-2 text-left text-text-secondary">Face 1</th>
                                                    <th className="px-3 py-2 text-left text-text-secondary">Face 2</th>
                                                    <th className="px-3 py-2 text-left text-text-secondary">Similarity</th>
                                                    <th className="px-3 py-2 text-left text-text-secondary">Distance</th>
                                                    <th className="px-3 py-2 text-left text-text-secondary">Would Group?</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {comparisons.map((c, i) => {
                                                    const wouldGroup = c.distance <= eps;
                                                    return (
                                                        <tr key={i} className="border-t border-border">
                                                            <td className="px-3 py-2 font-mono text-text-secondary">#{c.face1}</td>
                                                            <td className="px-3 py-2 font-mono text-text-secondary">#{c.face2}</td>
                                                            <td className="px-3 py-2">
                                                                <span className={`font-mono ${c.similarity >= threshold ? 'text-success' : 'text-warning'}`}>
                                                                    {(c.similarity * 100).toFixed(1)}%
                                                                </span>
                                                            </td>
                                                            <td className="px-3 py-2">
                                                                <span className={`font-mono ${c.distance <= eps ? 'text-success' : 'text-danger'}`}>
                                                                    {c.distance.toFixed(4)}
                                                                </span>
                                                            </td>
                                                            <td className="px-3 py-2">
                                                                {wouldGroup ? (
                                                                    <span className="text-success">✓ Yes</span>
                                                                ) : (
                                                                    <span className="text-danger">✗ No (dist &gt; {eps.toFixed(2)})</span>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>

                                    {/* Analysis */}
                                    {comparisons.some(c => c.distance > eps) && (
                                        <div className="mt-3 bg-warning/20 border border-warning/50 p-3 rounded text-warning text-xs">
                                            <strong>⚠️ Why not grouped:</strong> Some face pairs have distance &gt; eps ({eps.toFixed(2)}).
                                            DBSCAN won't cluster them unless they're connected through other close faces.
                                            <br /><br />
                                            <strong>Try:</strong> Lower the similarity threshold (more loose grouping) or these may genuinely be different people to the AI.
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* FAISS Index Status */}
                            {indexStatus && (
                                <div className="bg-surface-1/50 p-4 rounded-lg">
                                    <h4 className="text-sm font-medium text-text-secondary mb-2">FAISS Index Status</h4>
                                    <div className="grid grid-cols-2 gap-2 text-sm">
                                        <div className="text-text-secondary">Index Loaded:</div>
                                        <div className={indexStatus.loaded ? 'text-success' : 'text-danger'}>
                                            {indexStatus.loaded ? 'Yes' : 'No'}
                                        </div>
                                        <div className="text-text-secondary">Indexed Vectors:</div>
                                        <div className="text-text-primary font-mono">{indexStatus.total_vectors}</div>
                                        <div className="text-text-secondary">ID Map Size:</div>
                                        <div className="text-text-primary font-mono">{indexStatus.id_map_size}</div>
                                    </div>
                                </div>
                            )}

                            {/* Selected Face IDs */}
                            <div className="bg-surface-1/50 p-4 rounded-lg">
                                <h4 className="text-sm font-medium text-text-secondary mb-2">Selected Face IDs</h4>
                                <div className="font-mono text-xs text-text-secondary break-all">
                                    {faceIds.join(', ')}
                                </div>
                                {clusterDebug && (
                                    <div className="mt-2 pt-2 border-t border-border">
                                        <span className="text-xs text-text-secondary">Cluster Assignment: </span>
                                        {faceIds.map((id, i) => {
                                            const cluster = getClusterForFace(id);
                                            return (
                                                <span key={id} className="font-mono text-xs">
                                                    {i > 0 && ', '}
                                                    <span className={cluster === -1 ? 'text-danger' : cluster === null ? 'text-text-tertiary' : 'text-success'}>
                                                        #{id}→{cluster === -1 ? 'Noise' : cluster === null ? '?' : `C${cluster}`}
                                                    </span>
                                                </span>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {/* Debug Clustering Section */}
                            <div className="bg-warning/20 border border-warning/30 p-4 rounded-lg">
                                <div className="flex items-center justify-between mb-3">
                                    <h4 className="text-sm font-medium text-warning">🔬 Run Full Cluster Debug</h4>
                                    <button
                                        onClick={runDebugCluster}
                                        disabled={loading || loadingSuggestions}
                                        className="px-3 py-1.5 bg-warning/20 hover:bg-warning/30 text-warning border border-warning/30 rounded text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        {loading ? 'Running...' : 'Run DBSCAN Debug'}
                                    </button>
                                </div>

                                {clusterDebug && (
                                    <div className="space-y-3 text-xs">
                                        <div className="grid grid-cols-3 gap-2">
                                            <div className="bg-surface-1/50 p-2 rounded">
                                                <div className="text-text-secondary">Total Faces</div>
                                                <div className="text-text-primary font-mono text-lg">{clusterDebug.total_faces}</div>
                                            </div>
                                            <div className="bg-surface-1/50 p-2 rounded">
                                                <div className="text-text-secondary">Clusters Found</div>
                                                <div className="text-success font-mono text-lg">{clusterDebug.cluster_count}</div>
                                            </div>
                                            <div className="bg-surface-1/50 p-2 rounded">
                                                <div className="text-text-secondary">Noise (Unclustered)</div>
                                                <div className="text-danger font-mono text-lg">{clusterDebug.noise_count}</div>
                                            </div>
                                        </div>

                                        <div className="bg-surface-1/50 p-2 rounded">
                                            <div className="text-text-secondary mb-1">Distance Stats</div>
                                            <div className="grid grid-cols-3 gap-2 font-mono">
                                                <span>Min: <span className="text-success">{clusterDebug.distance_stats?.min}</span></span>
                                                <span>Mean: <span className="text-warning">{clusterDebug.distance_stats?.mean}</span></span>
                                                <span>Max: <span className="text-danger">{clusterDebug.distance_stats?.max}</span></span>
                                            </div>
                                        </div>

                                        <div className="bg-surface-1/50 p-2 rounded">
                                            <div className="text-text-secondary mb-1">Pair Analysis (eps={clusterDebug.eps_threshold})</div>
                                            <div className="font-mono">
                                                <span className="text-success">{clusterDebug.pairs_within_eps}</span> within eps,
                                                <span className="text-danger ml-2">{clusterDebug.pairs_outside_eps}</span> outside eps
                                            </div>
                                        </div>

                                        {clusterDebug.cluster_sizes && (
                                            <div className="bg-surface-1/50 p-2 rounded">
                                                <div className="text-text-secondary mb-1">Cluster Sizes</div>
                                                <div className="font-mono text-text-secondary">
                                                    [{clusterDebug.cluster_sizes.slice(0, 10).join(', ')}{clusterDebug.cluster_sizes.length > 10 ? '...' : ''}]
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {!clusterDebug && (
                                    <p className="text-xs text-warning/60">
                                        Click "Run DBSCAN Debug" to see which cluster each selected face belongs to and detailed clustering statistics.
                                    </p>
                                )}
                            </div>
                        </div>
                    )}


                    {/* Named Person Suggestions Results */}
                    {suggestions.length > 0 && (
                        <div>
                            <h4 className="text-sm font-medium text-text-secondary mb-2">Named Person Suggestions</h4>
                            <div className="bg-surface-1/30 rounded-lg overflow-hidden border border-border">
                                <table className="w-full text-sm">
                                    <thead className="bg-surface-1">
                                        <tr>
                                            <th className="px-3 py-2 text-left text-text-secondary">Person</th>
                                            <th className="px-3 py-2 text-left text-text-secondary">Match %</th>
                                            <th className="px-3 py-2 text-left text-text-secondary">Distance</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {suggestions.map((s, i) => {
                                            if (!s) return null;
                                            return (
                                                <tr key={i} className="border-t border-border">
                                                    <td className="px-3 py-2 text-text-primary">{s.person_name || 'Unknown'}</td>
                                                    <td className="px-3 py-2 text-success">
                                                        {typeof s.similarity === 'number' ? (s.similarity * 100).toFixed(1) : '0.0'}%
                                                    </td>
                                                    <td className="px-3 py-2 font-mono text-text-secondary">
                                                        <span className={((typeof s.distance === 'number') && s.distance <= eps) ? 'text-success' : 'text-danger'}>
                                                            {typeof s.distance === 'number' ? s.distance.toFixed(4) : 'N/A'}
                                                        </span>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Check Button (Empty State) */}
                    {suggestions.length === 0 && faceIds.length > 0 && (
                        <div className="bg-surface-1/30 border border-border p-3 rounded flex items-center justify-between mt-4">
                            <span className="text-xs text-text-secondary flex items-center gap-2">
                                Check if selected faces match named persons in your database
                                {hasSearched && <span className="text-warning font-bold ml-2">⚠️ No matches found</span>}
                            </span>
                            <button
                                onClick={loadSuggestions}
                                disabled={loadingSuggestions || loading}
                                className="px-3 py-1.5 bg-success/20 hover:bg-success/30 text-success border border-success/30 rounded text-xs transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {loadingSuggestions ? 'Checking...' : (hasSearched ? 'Check Again' : 'Check Named Persons')}
                            </button>
                        </div>
                    )}

                    <div className="mt-6 flex justify-end gap-3">
                        <button
                            onClick={loadData}
                            disabled={loading}
                            className="px-4 py-2 bg-surface-1 hover:bg-surface-3 text-text-secondary rounded text-sm transition-colors"
                        >
                            Refresh
                        </button>
                        <button
                            onClick={onClose}
                            className="px-4 py-2 bg-accent hover:bg-accent-hover text-accent-contrast rounded text-sm transition-colors"
                        >
                            Close
                        </button>
                    </div>

                    <Dialog.Close asChild>
                        <button className="absolute top-4 right-4 text-text-secondary hover:text-text-primary">
                            <Cross2Icon />
                        </button>
                    </Dialog.Close>
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root >
    );
};

export default FaceDebugModal;
