import type { CSSProperties, Ref } from 'react'
import { EyeIcon } from 'lucide-react'
import FaceThumbnail from './FaceThumbnail'
import ClusterList from './ClusterList'
import { ClusterToolbar, ClusterToolbarButton } from './ClusterToolbar'
import type { IgnoredSource, useIgnoredFaces } from '../hooks/useIgnoredFaces'
import type { Face } from '../types'

export type IgnoredFacesController = ReturnType<typeof useIgnoredFaces>

const format = (count: number) => count.toLocaleString('en-US')

interface IgnoredFacesProps {
    ctrl: IgnoredFacesController
    containerRef: Ref<HTMLDivElement>
    gridStyle: CSSProperties
    fetchFacesByIds: (ids: number[]) => Promise<Face[]>
    onViewPhoto: (photoId: number) => void
}

/** Set aside > Ignored: the faces the user (or the background check) ignored, with Restore. Groups similar faces on request. */
export default function IgnoredFaces({ ctrl, containerRef, gridStyle, fetchFacesByIds, onViewPhoto }: IgnoredFacesProps) {
    const { faces, controller } = ctrl
    const selected = controller.selectedFaceIds
    const choices: { id: IgnoredSource; label: string }[] = [
        { id: 'all', label: `All (${format(ctrl.counts?.total ?? 0)})` },
        { id: 'user', label: `Ignored by you (${format(ctrl.counts?.user ?? 0)})` },
        { id: 'background_verification', label: `Ignored by the background check (${format(ctrl.counts?.background ?? 0)})` },
    ]

    return (
        <div className="space-y-4">
            <div className="bg-surface-1/30 p-4 rounded-xl border border-border/50 space-y-3">
                <div className="flex rounded-lg overflow-hidden border border-border w-fit" role="group" aria-label="Who ignored the face">
                    {choices.map(choice => (
                        <button
                            key={choice.id}
                            onClick={() => ctrl.source !== choice.id && ctrl.setSource(choice.id)}
                            aria-pressed={ctrl.source === choice.id}
                            className={`px-3 py-1 text-xs font-medium ${ctrl.source === choice.id ? 'bg-accent-subtle text-accent' : 'bg-surface-0 text-text-secondary hover:text-text-primary'}`}
                        >
                            {choice.label}
                        </button>
                    ))}
                </div>
                <ClusterToolbar
                    selectedCount={selected.size}
                    onSelectAll={controller.selectAll}
                    onClearSelection={controller.clearSelection}
                    sizeFilter="all"
                    onSizeFilterChange={() => { }}
                    filteredCount={faces.length}
                >
                    <div className="flex gap-2">
                        {selected.size > 0 && (
                            <ClusterToolbarButton label="Restore Selected" onClick={() => ctrl.handleRestore(Array.from(selected))} variant="primary" />
                        )}
                        <button
                            onClick={ctrl.handleClusterToggle}
                            className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors flex items-center gap-2 ${ctrl.isGrouping
                                ? 'bg-accent-subtle text-accent border-accent/50'
                                : 'bg-surface-1 text-text-secondary border-border hover:bg-surface-3'
                                }`}
                        >
                            {ctrl.isGrouping ? 'Disable Groups' : 'Group Similar'}
                        </button>
                    </div>
                </ClusterToolbar>
            </div>

            {ctrl.loading && faces.length === 0 ? (
                <div className="flex justify-center p-20"><div className="animate-spin h-8 w-8 border-4 border-accent rounded-full border-t-transparent" /></div>
            ) : ctrl.isGrouping ? (
                <ClusterList
                    clusters={controller.displayedClusters}
                    selectedFaceIds={selected}
                    toggleFace={controller.toggleFace}
                    toggleGroup={controller.toggleGroup}
                    fetchFacesByIds={fetchFacesByIds}
                    handleNameGroup={async () => { }}
                    handleUngroup={() => { }}
                    handleIgnoreGroup={() => { }}
                    handleOpenNaming={async () => { }}
                    hasMoreGroups={controller.hasMore}
                    remainingGroupCount={controller.remainingCount}
                    onLoadMore={controller.loadMore}
                    totalGroupCount={controller.filteredClusters.length}
                    focusedIndex={controller.focusedClusterIndex}
                />
            ) : (
                <div ref={containerRef} style={gridStyle}>
                    {faces.map(face => (
                        <div key={face.id} className={`aspect-square rounded-lg overflow-hidden border-2 cursor-pointer relative group ${selected.has(face.id) ? 'border-success' : 'border-transparent hover:border-border'}`} onClick={() => controller.toggleFace(face.id)}>
                            <FaceThumbnail
                                src={`local-resource://${encodeURIComponent(face.file_path || '')}`}
                                fallbackSrc={`local-resource://${encodeURIComponent(face.preview_cache_path || face.file_path || '')}`}
                                box={face.box}
                                originalImageWidth={face.width}
                                useServerCrop={true}
                                className="w-full h-full object-cover"
                            />
                            {selected.has(face.id) && <div className="absolute inset-0 bg-success/20 flex items-center justify-center">✓</div>}
                            <button
                                className="absolute bottom-1 right-1 p-1 bg-surface-0/80 text-text-primary rounded-full opacity-0 group-hover:opacity-100 transition hover:bg-accent-hover z-20 shadow-lg"
                                title="View Original Photo"
                                onClick={(event) => { event.stopPropagation(); onViewPhoto(face.photo_id) }}
                            >
                                <EyeIcon className="w-3 h-3" />
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {!ctrl.isGrouping && faces.length < ctrl.totalCount && (
                <div className="flex justify-center mt-8">
                    <button onClick={ctrl.handleLoadMore} className="px-6 py-2 bg-surface-1 hover:bg-surface-3 rounded-full text-sm font-medium transition-colors">Load More ({ctrl.totalCount - faces.length} remaining)</button>
                </div>
            )}
        </div>
    )
}
