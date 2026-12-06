import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { requestProfileViews } from '../utils/edgeCaseIntent';
import { useDynamicGrid } from '../hooks/useDynamicGrid';
import PersonFaceItem from '../components/PersonFaceItem';
import BlurryFacesModal from '../components/BlurryFacesModal';
import AllFacesModal from '../components/AllFacesModal';
import TargetedScanModal from '../components/TargetedScanModal';
import RenameModal from '../components/modals/RenameModal';
import EditPersonNameModal from '../components/modals/EditPersonNameModal';
import OutlierReviewModal from '../components/OutlierReviewModal';
import ActionDropdown from '../components/ui/ActionDropdown';
import EraCard from '../components/EraCard';
import { useAI } from '../context/AIContext';
import { usePersonDetail } from '../hooks/usePersonDetail';

const PersonDetail = () => {
    const { personId } = useParams();
    const navigate = useNavigate();
    const { setThrottled } = useAI();
    const { containerRef, gridStyle } = useDynamicGrid({ storageKey: 'personDetail', default: 6 });

    // UI State for Modals
    const [isBlurryModalOpen, setIsBlurryModalOpen] = useState(false);
    const [isAllFacesModalOpen, setIsAllFacesModalOpen] = useState(false);
    const [isNameEditOpen, setIsNameEditOpen] = useState(false);
    const [isRenameModalOpen, setIsRenameModalOpen] = useState(false);
    const [isScanModalOpen, setIsScanModalOpen] = useState(false);
    const [isOutlierModalOpen, setIsOutlierModalOpen] = useState(false);
    const [auditMode, setAuditMode] = useState(false);

    // Alert State (for drift detection)
    const [alerts, setAlerts] = useState<Array<{
        id: number;
        alert_type: string;
        message: string;
        drift_distance: number | null;
        created_at: string;
    }>>([]);

    // Business Logic from Hook
    const {
        person,
        faces,
        loading,
        selectedFaces,
        isScanning,
        toggleSelection,
        clearSelection,
        selectAll,
        refresh,
        actions,
        // Eras
        eras,
        // Outlier detection (Phase 1)
        outliers,
        isAnalyzingOutliers
    } = usePersonDetail(personId);

    // AI Throttling on mount
    useEffect(() => {
        setThrottled(true);
        return () => setThrottled(false);
    }, [setThrottled]);

    // Fetch alerts for this person
    const loadAlerts = useCallback(async () => {
        if (!personId) return;
        try {
            // @ts-ignore
            const personAlerts = await window.ipcRenderer.invoke('person:getAlerts', parseInt(personId));
            setAlerts(personAlerts || []);
        } catch (err) {
            console.error('Failed to load alerts:', err);
        }
    }, [personId]);

    useEffect(() => {
        loadAlerts();
    }, [loadAlerts]);

    const dismissAlert = async (alertId: number) => {
        try {
            // @ts-ignore
            await window.ipcRenderer.invoke('person:dismissAlert', alertId);
            setAlerts(prev => prev.filter(a => a.id !== alertId));
        } catch (err) {
            console.error('Failed to dismiss alert:', err);
        }
    };

    const dismissAllAlerts = async () => {
        if (!personId) return;
        try {
            // @ts-ignore
            await window.ipcRenderer.invoke('person:dismissAllAlerts', parseInt(personId));
            setAlerts([]);
        } catch (err) {
            console.error('Failed to dismiss alerts:', err);
        }
    };

    // Handlers
    const onRenamePerson = async (newName: string) => {
        const success = await actions.renamePerson(newName);
        if (success) {
            setIsNameEditOpen(false);
        }
    };

    const onMoveFaces = useCallback(async (targetName: string) => {
        const success = await actions.moveFaces(targetName);
        if (success) {
            setIsRenameModalOpen(false);
        }
    }, [actions]);

    // Stable close handler
    const onRenameModalClose = useCallback(() => setIsRenameModalOpen(false), []);

    const onStartScan = async (options: { folderPath?: string, onlyWithFaces?: boolean }) => {
        setIsScanModalOpen(false);
        await actions.startTargetedScan(options);
    };

    const onSetCover = async (faceId: number) => {
        await actions.setCover(faceId);
    };

    const onShuffleCover = async () => {
        // Pick a random face from the top 50 sharpest faces to ensure quality
        if (faces.length === 0) return;

        // Filter valid candidates (sharp enough)
        const candidates = faces
            .filter(f => !f.is_ignored && (f.blur_score || 0) > 20)
            .sort((a, b) => (b.blur_score || 0) - (a.blur_score || 0))
            .slice(0, 50);

        const pool = candidates.length > 0 ? candidates : faces;
        const randomFace = pool[Math.floor(Math.random() * pool.length)];

        if (randomFace) {
            await actions.setCover(randomFace.id);
        }
    };

    const onUnpinCover = async () => {
        await actions.setCover(null);
    };

    // Snapshot state for modal
    const [facesToMove, setFacesToMove] = useState<number[]>([]);

    // Initial loading state (no person data yet)
    if (loading && !person) return <div className="p-8 text-text-primary flex items-center justify-center h-full">Loading...</div>;

    // Error state
    if (!person) return <div className="p-8 text-text-primary flex items-center justify-center h-full">Person not found</div>;

    return (
        <div className="h-full flex flex-col bg-surface-0 text-text-primary p-6 overflow-hidden relative">
            {/* Alert Banner */}
            {alerts.length > 0 && (
                <div className="mb-4 bg-danger/40 border border-danger/50 rounded-xl p-4">
                    <div className="flex items-start justify-between mb-2">
                        <div className="flex items-center gap-2">
                            <div className="text-danger text-lg">⚠</div>
                            <h3 className="font-bold text-danger">Drift Alerts ({alerts.length})</h3>
                        </div>
                        <button
                            onClick={dismissAllAlerts}
                            className="text-xs text-danger/60 hover:text-danger px-2 py-1 rounded hover:bg-danger/30 transition-colors"
                        >
                            Dismiss All
                        </button>
                    </div>
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                        {alerts.map(alert => (
                            <div key={alert.id} className="flex items-start justify-between bg-danger/50 rounded-lg p-3">
                                <p className="text-sm text-danger/80 flex-1">
                                    {alert.message}
                                </p>
                                <button
                                    onClick={() => dismissAlert(alert.id)}
                                    className="ml-2 p-1 text-danger/60 hover:text-danger hover:bg-danger/30 rounded transition-colors shrink-0"
                                    title="Dismiss"
                                >
                                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                </button>
                            </div>
                        ))}
                    </div>
                    <p className="text-xs text-danger/60 mt-3">
                        Consider using "Find Misassigned" to review faces. If all faces match, you can safely dismiss these alerts.
                    </p>
                </div>
            )}

            {/* Header */}
            <div className="flex flex-wrap items-center gap-4 mb-6">
                {/* Left: Back button + Name */}
                <div className="flex items-center gap-4 shrink-0">
                    <button onClick={() => navigate(-1)} className="p-2 hover:bg-surface-2 rounded-full">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                        </svg>
                    </button>
                    <h1 className="text-3xl font-bold flex items-center gap-2">
                        {person.name}
                        <button
                            onClick={() => setIsNameEditOpen(true)}
                            className="p-1.5 text-text-tertiary hover:text-text-primary hover:bg-surface-2 rounded-md transition-colors"
                            title="Rename Person"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                            </svg>
                        </button>
                    </h1>
                    <span className="text-text-secondary text-sm whitespace-nowrap">({faces.length} faces)</span>
                    {/* Cover controls */}
                    <div className="flex gap-2 border-l border-border pl-4">
                        {person.cover_face_id ? (
                            <button
                                onClick={onUnpinCover}
                                className="p-2 text-warning hover:bg-warning/10 rounded-lg transition-colors"
                                title="Unpin Cover Photo (Revert to Auto)"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                                    <path d="M11 3a1 1 0 10-2 0v1a1 1 0 102 0V3zM15.657 5.757a1 1 0 00-1.414-1.414l-.707.707a1 1 0 001.414 1.414l.707-.707zM18 10a1 1 0 01-1 1h-1a1 1 0 110-2h1a1 1 0 011 1zM5.05 6.464A1 1 0 106.464 5.05l-.707-.707a1 1 0 00-1.414 1.414l.707.707zM5 10a1 1 0 01-1 1H3a1 1 0 110-2h1a1 1 0 011 1zM8 16v-1h4v1a2 2 0 11-4 0zM12 14c.015-.34.208-.646.477-.859a4 4 0 10-4.954 0c.27.213.462.519.476.859h4.002z" />
                                </svg>
                            </button>
                        ) : (
                            <button
                                onClick={onShuffleCover}
                                className="p-2 text-text-secondary hover:text-text-primary hover:bg-surface-2 rounded-lg transition-colors"
                                title="Shuffle Cover Photo"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                </svg>
                            </button>
                        )}
                    </div>
                </div>

                {/* Center/Right: Action buttons */}
                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        onClick={() => { requestProfileViews(person.id); navigate('/people'); }}
                        title="Unassigned faces seen from the side that resemble this person's confirmed turned faces (you confirm each)"
                        className="bg-surface-1 hover:bg-surface-3 text-text-secondary border border-border-strong px-4 py-2 rounded-lg transition-colors flex items-center gap-2 shrink-0"
                    >
                        Find profile views
                    </button>

                    <button
                        onClick={() => setIsBlurryModalOpen(true)}
                        className="bg-surface-1 hover:bg-surface-3 text-text-secondary border border-border-strong px-4 py-2 rounded-lg transition-colors flex items-center gap-2 shrink-0"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                        Cleanup Blurry
                    </button>

                    <button
                        onClick={() => setIsAllFacesModalOpen(true)}
                        className="bg-surface-1 hover:bg-surface-3 text-text-secondary border border-border-strong px-4 py-2 rounded-lg transition-colors flex items-center gap-2 shrink-0"
                        title="Review complete list of faces"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                        </svg>
                        Review All
                    </button>

                    {/* Secondary Actions Dropdown */}
                    <ActionDropdown
                        label="More Actions"
                        testId="person-detail-actions"
                        items={[
                            {
                                label: isAnalyzingOutliers ? 'Analyzing...' : 'Find Misassigned',
                                icon: (
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                    </svg>
                                ),
                                onClick: async () => {
                                    setAuditMode(false);
                                    const found = await actions.findOutliers();
                                    await loadAlerts(); // a clean check clears the drift alert
                                    if (found && found.length > 0) {
                                        setIsOutlierModalOpen(true);
                                    }
                                },
                                loading: isAnalyzingOutliers,
                            },
                            {
                                label: isAnalyzingOutliers ? 'Auditing...' : 'Find Misassigned (Audit Confirmed)',
                                icon: (
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </svg>
                                ),
                                onClick: async () => {
                                    setAuditMode(true);
                                    // @ts-ignore
                                    const found = await actions.auditConfirmed();
                                    await loadAlerts();
                                    if (found && found.length > 0) {
                                        setIsOutlierModalOpen(true);
                                    }
                                },
                                loading: isAnalyzingOutliers,
                            },
                            {
                                label: 'Recalculate Model',
                                icon: (
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                    </svg>
                                ),
                                onClick: actions.recalculateModel,
                            },
                            {
                                label: 'Generate Eras',
                                icon: (
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </svg>
                                ),
                                onClick: actions.generateEras,
                            },
                            {
                                label: isScanning ? 'Preparing...' : `Scan Library for ${person.name}`,
                                icon: (
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                                    </svg>
                                ),
                                onClick: () => setIsScanModalOpen(true),
                                disabled: isScanning,
                                variant: 'primary',
                            },
                        ]}
                    />

                    {/* Selection Controls */}
                    <div className="flex gap-2 border-l border-border pl-4 ml-2 shrink-0">
                        <button
                            onClick={selectAll}
                            className="text-text-secondary hover:text-text-primary text-sm px-2 py-1 rounded hover:bg-surface-2 transition-colors whitespace-nowrap"
                            title="Select all faces"
                        >
                            Select All
                        </button>
                        {selectedFaces.size > 0 && (
                            <button
                                onClick={clearSelection}
                                className="text-text-secondary hover:text-text-primary text-sm px-2 py-1 rounded hover:bg-surface-2 transition-colors whitespace-nowrap"
                                title="Clear selection"
                            >
                                Clear ({selectedFaces.size})
                            </button>
                        )}
                    </div>
                </div>
                {/* Loading Overlay for Refreshes */}
                {loading && (
                    <div className="absolute inset-0 z-50 flex items-center justify-center bg-scrim backdrop-blur-[1px]">
                        <div className="bg-surface-0/80 p-4 rounded-full shadow-2xl border border-accent/50">
                            <div className="animate-spin rounded-full h-8 w-8 border-2 border-accent/50 border-t-accent" />
                        </div>
                    </div>
                )}
            </div>

            {/* Modals */}
            <BlurryFacesModal
                open={isBlurryModalOpen}
                onOpenChange={setIsBlurryModalOpen}
                personId={personId ? parseInt(personId) : null}
                onDeleteComplete={refresh}
            />

            <AllFacesModal
                isOpen={isAllFacesModalOpen}
                onClose={() => setIsAllFacesModalOpen(false)}
                personId={personId ? parseInt(personId) : 0}
                personName={person.name}
                onUpdate={refresh}
            />

            <TargetedScanModal
                isOpen={isScanModalOpen}
                onClose={() => setIsScanModalOpen(false)}
                onStart={onStartScan}
                onSuccess={refresh}
                personName={person?.name}
                personId={person?.id}
            />

            <RenameModal
                isOpen={isRenameModalOpen}
                onClose={onRenameModalClose}
                onConfirm={onMoveFaces}
                initialValue=""
                count={facesToMove.length}
                faceIds={facesToMove}
                showSuggestions={false}
            />

            <EditPersonNameModal
                isOpen={isNameEditOpen}
                onClose={() => setIsNameEditOpen(false)}
                currentName={person.name}
                onRename={onRenamePerson}
            />

            <OutlierReviewModal
                isOpen={isOutlierModalOpen}
                onClose={() => setIsOutlierModalOpen(false)}
                personName={person.name}
                outliers={outliers}
                isAuditMode={auditMode}
                onRemoveFaces={async (faceIds) => {
                    // @ts-ignore
                    await window.ipcRenderer.invoke('db:unassignFaces', faceIds);
                    actions.resolveOutliers(faceIds);
                }}
                onMoveFaces={async (faceIds, targetName) => {
                    // @ts-ignore
                    await window.ipcRenderer.invoke('db:moveFacesToPerson', faceIds, targetName);
                    actions.resolveOutliers(faceIds);
                }}
                onConfirmFaces={async (faceIds) => {
                    // @ts-ignore
                    await window.ipcRenderer.invoke('db:confirmFaces', faceIds);
                    // Confirmed faces are removed from outliers list (handled in modal)
                }}
                onIgnoreFaces={async (faceIds) => {
                    // @ts-ignore
                    await window.ipcRenderer.invoke('db:ignoreFaces', faceIds);
                    actions.resolveOutliers(faceIds);
                }}
                onRefresh={refresh}
            />

            {/* Pose Centroid Stats (Phase 105-3) */}
            {((person.frontal_face_count ?? 0) > 0 || (person.profile_face_count ?? 0) > 0) && (
                <div className="mb-4 flex items-center gap-3 text-xs text-text-tertiary">
                    <span className="font-medium text-text-secondary">Pose centroids:</span>
                    {(person.frontal_face_count ?? 0) > 0 && (
                        <span className="flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-success inline-block" />
                            Frontal {person.frontal_face_count}
                        </span>
                    )}
                    {(person.profile_face_count ?? 0) > 0 && (
                        <span className="flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-warning inline-block" />
                            Profile {person.profile_face_count}
                        </span>
                    )}
                </div>
            )}

            {/* Eras List (if any) */}
            {eras && eras.length > 0 && (
                <div className="mb-6 bg-surface-1/50 p-4 rounded-xl border border-border">
                    <h3 className="text-sm uppercase tracking-wider text-text-secondary font-bold mb-3 flex items-center gap-2">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        Generated Eras
                    </h3>
                    <div className="flex flex-wrap gap-3">
                        {eras.map((era: any) => (
                            <EraCard
                                key={era.id}
                                era={era}
                                onDelete={() => actions.deleteEra(era.id)}
                                onRename={actions.renameEra}
                            />
                        ))}
                    </div>
                </div>
            )}

            {/* Faces Grid */}
            <div ref={containerRef} className="flex-1 overflow-y-auto pr-2">
                <div style={{ ...gridStyle, gap: '1rem' }}>
                    {faces.map(face => (
                        <PersonFaceItem
                            key={face.id}
                            face={face}
                            isSelected={selectedFaces.has(face.id)}
                            toggleSelection={toggleSelection}
                            isCover={person.cover_face_id === face.id}
                            onSetCover={onSetCover}
                        />
                    ))}
                </div>
            </div>

            {/* Floating Selection Action Bar */}
            {selectedFaces.size > 0 && (
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-surface-0 border border-border shadow-2xl rounded-full px-6 py-3 flex items-center gap-4 z-50 animate-in slide-in-from-bottom-4 fade-in duration-200">
                    <div className="text-sm font-medium text-text-primary border-r border-border pr-4">
                        {selectedFaces.size} selected
                    </div>
                    <button
                        onClick={async () => {
                            // @ts-ignore
                            await window.ipcRenderer.invoke('db:confirmFaces', Array.from(selectedFaces));
                            clearSelection();
                            refresh();
                        }}
                        className="text-sm font-medium text-success transition-colors flex items-center gap-2"
                        title="Mark as correctly assigned"
                    >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        Confirm
                    </button>
                    <button
                        onClick={() => {
                            setFacesToMove(Array.from(selectedFaces));
                            setIsRenameModalOpen(true);
                        }}
                        className="text-sm font-medium text-accent transition-colors flex items-center gap-2"
                    >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                        </svg>
                        Move / Rename
                    </button>
                    <button
                        onClick={actions.ignoreFaces}
                        className="text-sm font-medium text-danger transition-colors flex items-center gap-2"
                    >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                        </svg>
                        Ignore
                    </button>
                    <div className="border-l border-border pl-4">
                        <button
                            onClick={clearSelection}
                            className="text-xs text-text-tertiary hover:text-text-secondary transition-colors"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            )}
        </div >
    );
};

export default PersonDetail;
