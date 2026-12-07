import { BanIcon, CheckIcon, EyeIcon, Trash2Icon, XIcon } from 'lucide-react'
import { useState, useEffect, memo } from 'react'
import { liveClusterSuggestion, storedClusterSuggestion, suggestionBasis } from '../utils/clusterSuggestion'
import { spreadSample } from '../../electron/core/services/suggestionAgreement'
import { Face } from '../types'
import FaceThumbnail from './FaceThumbnail'
import { useScan } from '../context/ScanContext'
import { usePeople } from '../context/PeopleContext'
import { useDynamicGrid } from '../hooks/useDynamicGrid'

/** How many faces of a group are matched against the people when no stored match decides it. */
const LIVE_SAMPLE_SIZE = 20

interface ClusterRowProps {
    faceIds: number[]
    /** The group's faces in all, when the Pose buttons narrowed `faceIds`; its suggestion is still worked out from all of them. */
    allFaceIds?: number[]
    /** The group's number of faces in all, when `faceIds` is narrowed. */
    totalSize?: number
    initialSuggestion?: { personId: number, personName: string, similarity: number }
    index: number
    selectedFaceIds: Set<number>
    toggleFace: (id: number) => void
    toggleGroup: (ids: number[]) => void
    fetchFacesByIds: (ids: number[]) => Promise<Face[]>
    /** Naming (the suggestion, Accept, Name, Ungroup) is offered only when these are given; a list that only reviews faces leaves them out. */
    onNameGroup?: (ids: number[], name: string, confirm?: boolean) => Promise<void>
    onIgnoreGroup: (ids: number[]) => void
    /** Remove: not a face. Left out where the group's faces cannot be removed (e.g. discoveries). */
    onRemoveGroup?: (ids: number[]) => void
    onUngroup?: (index: number) => void
    onOpenNaming?: (ids: number[]) => void
    isFocused?: boolean
    onFocus?: (index: number) => void
    onSuggestionFound?: (index: number, suggestion: any) => void
}

const ClusterRow = memo(({
    faceIds,
    allFaceIds,
    totalSize,
    initialSuggestion,
    index,
    selectedFaceIds,
    toggleFace,
    toggleGroup,
    fetchFacesByIds,
    onNameGroup,
    onIgnoreGroup,
    onRemoveGroup,
    onUngroup,
    onOpenNaming,
    isFocused,
    onFocus,
    onSuggestionFound
}: ClusterRowProps) => {
    const [clusterFaces, setClusterFaces] = useState<Face[]>([])
    /** The faces the suggestion comes from: the shown ones, or the whole group when the Pose buttons narrowed it. */
    const [basisFaces, setBasisFaces] = useState<Face[] | null>(null)
    const [loaded, setLoaded] = useState(false)
    const [suggestion, setSuggestion] = useState<any>(null)
    const { viewPhoto } = useScan()
    const { matchBatch } = usePeople()
    const { containerRef, gridStyle } = useDynamicGrid({ storageKey: 'clusterRow', default: 8 })

    useEffect(() => {
        let mounted = true;

        // Reset state when faceIds changes
        setLoaded(false)
        setClusterFaces([])
        setBasisFaces(null)
        setSuggestion(null)

        // Cap at 150 faces per group as requested
        const displayIds = faceIds.slice(0, 150);

        const narrowed = allFaceIds !== undefined && allFaceIds.length !== faceIds.length
        Promise.all([
            fetchFacesByIds(displayIds),
            narrowed ? fetchFacesByIds(allFaceIds.slice(0, 150)) : Promise.resolve(null),
        ]).then(([shown, whole]) => {
            if (mounted) {
                setClusterFaces(shown)
                setBasisFaces(whole)
                setLoaded(true)
            }
        })
        return () => { mounted = false }
    }, [faceIds, allFaceIds, fetchFacesByIds])

    // Get Suggestions
    const { people } = usePeople();

    const canName = Boolean(onNameGroup)
    useEffect(() => {
        if (!canName || !loaded || clusterFaces.length === 0) return;

        // 0. Use Backend Suggestion if available (Fastest)
        if (initialSuggestion) {
            setSuggestion(initialSuggestion);
            onSuggestionFound?.(index, initialSuggestion);
            return;
        }

        // 1. Check for stored suggestions (Scan-Time Tiering): the person most of the group was matched to.
        // Faces turned away from the camera never count (see suggestionBasis).
        const basis = basisFaces ?? clusterFaces
        const stored = storedClusterSuggestion(basis, people);
        if (stored) {
            setSuggestion(stored);
            onSuggestionFound?.(index, stored);
            return; // Skip expensive matchBatch if we have a stored suggestion
        }

        // 2. Fallback to Real-time Matching (for old scans or unassigned): a sample spread over the group, so one lucky face cannot name it.
        const sampleDescriptors = spreadSample(suggestionBasis(basis), LIVE_SAMPLE_SIZE)
            .map(f => f.descriptor)
            .filter(d => d && d.length > 0);

        if (sampleDescriptors.length > 0) {
            let current = true;
            matchBatch(sampleDescriptors).then(results => {
                const live = liveClusterSuggestion(results, people);
                if (!current || !live) return;
                setSuggestion(live);
                onSuggestionFound?.(index, live);
            });
            return () => { current = false; };
        }
    }, [canName, loaded, clusterFaces, basisFaces, matchBatch, people]);

    // Memoize selection calculation to avoid recalc on every render if not needed
    // But since selectedFaceIds changes, this will run. The key is that React.memo on the COMPONENT 
    // prevents re-renders if props haven't changed.
    // However, selectedFaceIds IS changing every time we select something (it's a new Set).
    // So React.memo won't help unless we are careful.
    // Actually, passing the SET itself creates a new reference.
    // We should pass "isSelected" or similar if we want true isolation, but for a whole row that needs to check membership...
    // The trick is: If I select a face in Group A, Group B receives a new 'selectedFaceIds' Set.
    // So Group B re-renders.
    // To fix the "Reloading" issue (unmount/mount), just moving it out of the parent component is enough.
    // To fix the "Performance" issue (re-render), we might need more optimization, but extraction is step 1.

    // We will keep simple logic for now. Component extraction solves the "Reloading" (flicker/reset) issue.

    if (!loaded) return <div className="h-40 bg-surface-0/50 animate-pulse rounded-xl my-4"></div>
    if (clusterFaces.length === 0) return null;

    // Focus handling
    const handleFocus = () => {
        if (onFocus) onFocus(index);
    };

    return (
        <div
            className={`
                bg-surface-0/40 rounded-xl overflow-hidden border transition duration-200
                ${isFocused
                    ? 'border-accent ring-1 ring-accent/50 shadow-lg shadow-accent/10 scale-[1.002]'
                    : 'border-border hover:border-border'
                }
            `}
            style={{ minHeight: '140px' }}
            onClick={handleFocus}
        >
            {/* Header */}
            <div className="flex items-start justify-between p-3 border-b border-border/50 bg-surface-0/20">
                <div className="flex items-center gap-3">
                    {/* Select Checkbox */}
                    <div className="flex items-center h-5">
                        <input
                            type="checkbox"
                            checked={faceIds.every(id => selectedFaceIds.has(id))}
                            onChange={() => toggleGroup(faceIds)}
                            className="w-4 h-4 rounded border-border-strong bg-surface-1 text-accent focus:ring-accent focus:ring-offset-border cursor-pointer"
                            onClick={(e) => e.stopPropagation()} // Prevent focus jump when just selecting
                        />
                    </div>

                    <div className="flex flex-col">
                        <span className="text-xs text-text-tertiary font-medium">
                            {totalSize !== undefined && totalSize !== faceIds.length ? `${faceIds.length} of ${totalSize} faces` : `${faceIds.length} faces`}
                        </span>
                        {/* Suggestion Badge */}
                        {suggestion && (
                            <div className="flex items-center gap-2 mt-1 animate-fade-in">
                                <span className="text-xs text-text-secondary">Suggested:</span>
                                <span className="text-sm font-medium text-text-primary">
                                    {suggestion.personName || suggestion.name || (suggestion.person && suggestion.person.name)}
                                </span>
                                {suggestion.agreeing !== undefined && (
                                    <span className="text-xs text-text-tertiary">
                                        ({suggestion.agreeing} of {suggestion.sampled} faces checked match)
                                    </span>
                                )}
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        const nameToUse = suggestion.personName || suggestion.name || (suggestion.person && suggestion.person.name);
                                        if (nameToUse) {
                                            onNameGroup?.(faceIds, nameToUse, true);
                                        }
                                    }}
                                    className="ml-2 px-2 py-0.5 bg-success hover:bg-success/90 text-surface-0 text-[11px] font-bold uppercase tracking-wider rounded transition-colors shadow-sm"
                                >
                                    Accept
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
                    {suggestion ? (
                        <>
                            <ActionTooltip label="Accept (A)">
                                <button
                                    onClick={() => onNameGroup?.(faceIds, suggestion.personName || suggestion.person.name, true)}
                                    className="p-1.5 text-success hover:bg-success/15 rounded-lg transition-colors"
                                >
                                    <CheckIcon className="w-5 h-5" />
                                </button>
                            </ActionTooltip>

                            <ActionTooltip label="Ungroup / Reject">
                                <button
                                    onClick={() => onUngroup?.(index)}
                                    className="p-1.5 text-text-secondary hover:text-warning hover:bg-warning/10 rounded-lg transition-colors"
                                >
                                    <XIcon className="w-5 h-5" />
                                </button>
                            </ActionTooltip>
                        </>
                    ) : onOpenNaming ? (
                        <ActionTooltip label="Name">
                            <button
                                onClick={() => onOpenNaming(faceIds)}
                                aria-label="Name"
                                className="p-1.5 text-accent hover:bg-accent-subtle rounded-lg transition-colors"
                            >
                                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                                </svg>
                            </button>
                        </ActionTooltip>
                    ) : null}

                    <ActionTooltip label="Ignore">
                        <button
                            onClick={() => onIgnoreGroup(faceIds)}
                            aria-label="Ignore"
                            className="p-1.5 text-text-tertiary hover:text-danger hover:bg-danger/10 rounded-lg transition-colors"
                        >
                            <BanIcon className="w-5 h-5" />
                        </button>
                    </ActionTooltip>

                    {onRemoveGroup && (
                        <ActionTooltip label="Remove: not a face">
                            <button
                                onClick={() => onRemoveGroup(faceIds)}
                                aria-label="Remove: not a face"
                                className="p-1.5 text-text-tertiary hover:text-danger hover:bg-danger/10 rounded-lg transition-colors"
                            >
                                <Trash2Icon className="w-5 h-5" />
                            </button>
                        </ActionTooltip>
                    )}
                </div>
            </div>

            {/* Faces Grid */}
            <div ref={containerRef} style={{ padding: '0.75rem', ...gridStyle }}>
                {loaded ? (
                    clusterFaces.map((face) => (
                        <div
                            key={face.id}
                            className={`aspect-square rounded-lg overflow-hidden border cursor-pointer relative group ${selectedFaceIds.has(face.id)
                                ? 'border-accent ring-2 ring-accent/50'
                                : 'border-border hover:border-border-strong'
                                }`}
                            onClick={(e) => {
                                e.stopPropagation();
                                toggleFace(face.id);
                            }}
                        >
                            <FaceThumbnail
                                src={`local-resource://${encodeURIComponent(face.file_path || '')}`}
                                fallbackSrc={`local-resource://${encodeURIComponent(face.preview_cache_path || face.file_path || '')}`}
                                box={face.box}
                                originalImageWidth={face.width}
                                useServerCrop={true}
                                className="w-full h-full object-cover"
                            />

                            {selectedFaceIds.has(face.id) && (
                                <div className="absolute inset-0 bg-accent/30 flex items-center justify-center">
                                    <div className="bg-accent rounded-full p-0.5">
                                        <CheckIcon className="w-3 h-3 text-text-primary" />
                                    </div>
                                </div>
                            )}

                            {/* View Full Photo Button */}
                            <button
                                className="absolute bottom-1 right-1 p-1 bg-black/50 text-white rounded-full opacity-0 group-hover:opacity-100 transition hover:bg-accent-hover z-20 shadow-lg"
                                title="View Original Photo"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    viewPhoto(face.photo_id);
                                }}
                            >
                                <EyeIcon className="w-3 h-3" />
                            </button>
                        </div>
                    ))
                ) : (
                    // Skeletons
                    Array.from({ length: Math.min(faceIds.length, 12) }).map((_, i) => (
                        <div key={i} className="aspect-square rounded-lg bg-surface-1 animate-pulse" />
                    ))
                )}

                {faceIds.length > 20 && loaded && (
                    <div className="aspect-square rounded-lg bg-surface-1/50 flex items-center justify-center text-xs text-text-tertiary">
                        +{faceIds.length - clusterFaces.length}
                    </div>
                )}
            </div>
        </div>
    )
})

const ActionTooltip = ({ label, children }: { label: string, children: React.ReactNode }) => (
    <div className="group relative">
        {children}
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-surface-0 border border-border rounded text-xs text-text-secondary whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-20 shadow-lg">
            {label}
        </div>
    </div>
)

export default ClusterRow
