import { useState } from 'react'
import { EyeIcon, Undo2Icon } from 'lucide-react'
import FaceThumbnail from './FaceThumbnail'
import ConfirmationModal from './ConfirmationModal'
import { FloatingActionBar, FloatingActionButton } from './FloatingActionBar'
import { FloatingBarClearance, LoadMoreControls, SelectionToolbar } from './SelectionControls'
import { useSelectionShortcuts } from '../hooks/useSelectionShortcuts'
import type { RemovedFacesController, RemovedSource, RemovedTile } from '../hooks/useRemovedFaces'

const format = (count: number) => count.toLocaleString('en-US')
const faces = (count: number) => `${format(count)} ${count === 1 ? 'face' : 'faces'}`

function RemovedTileView({ tile, selected, onToggle, onViewPhoto }: { tile: RemovedTile; selected: boolean; onToggle: (faceId: number, extend?: boolean) => void; onViewPhoto: (photoId: number) => void }) {
    const who = tile.source === 'user' ? 'ignored by you' : 'ignored by the background check'
    return (
        <div
            data-testid={`removed-tile-${tile.faceId}`}
            title={`Removed ${tile.removedAt.slice(0, 10)}, ${who}`}
            onClick={(event) => onToggle(tile.faceId, event.shiftKey)}
            className={`aspect-square rounded-lg overflow-hidden border-2 cursor-pointer relative group ${selected ? 'border-accent' : 'border-transparent hover:border-border'}`}
        >
            <FaceThumbnail
                src={`local-resource://${encodeURIComponent(tile.filePath || '')}`}
                fallbackSrc={`local-resource://${encodeURIComponent(tile.previewPath || tile.filePath || '')}`}
                box={tile.box}
                originalImageWidth={tile.photoWidth ?? undefined}
                useServerCrop={true}
                className="w-full h-full object-cover opacity-70 group-hover:opacity-100 transition-opacity"
            />
            {selected && <div className="absolute inset-0 bg-accent/20 flex items-center justify-center">✓</div>}
            <button
                className="absolute bottom-1 right-1 p-1 bg-surface-0/80 text-text-primary rounded-full opacity-0 group-hover:opacity-100 transition hover:bg-accent-hover z-20 shadow-lg"
                title="View Original Photo"
                onClick={(event) => { event.stopPropagation(); onViewPhoto(tile.photoId) }}
            >
                <EyeIcon className="w-3 h-3" />
            </button>
        </div>
    )
}

interface RemovedFacesProps {
    ctrl: RemovedFacesController
    onViewPhoto: (photoId: number) => void
}

/**
 * Edge Cases, "Removed": the faces removed as "not a face", cut from their photos again. Read only: the data of these faces is gone, so they take part in
 * no matching or searching. Restore deletes the removed face and scans its photo again; the face is found again with a new description.
 */
export default function RemovedFaces({ ctrl, onViewPhoto }: RemovedFacesProps) {
    const { tiles, counts, source, selectedIds, busy } = ctrl
    const [asking, setAsking] = useState(false)
    useSelectionShortcuts({
        selectAll: ctrl.selectAllLoaded,
        selectNone: ctrl.selectNone,
        loadMoreAndSelect: ctrl.loadMoreAndSelect,
        hasSelection: selectedIds.size > 0,
        canLoadMore: ctrl.hasMore && !ctrl.loading,
    })

    const choices: { id: RemovedSource; label: string }[] = [
        { id: 'all', label: `All (${format(counts?.total ?? 0)})` },
        { id: 'user', label: `Ignored by you (${format(counts?.user ?? 0)})` },
        { id: 'background_verification', label: `Ignored by the background check (${format(counts?.background ?? 0)})` },
    ]

    return (
        <div className="space-y-4">
            <div className="bg-surface-1/30 p-4 rounded-xl border border-border/50 space-y-3">
                <div className="flex flex-wrap items-center gap-3 text-sm text-text-secondary">
                    <div className="flex rounded-lg overflow-hidden border border-border" role="group" aria-label="Who ignored the face">
                        {choices.map(choice => (
                            <button
                                key={choice.id}
                                onClick={() => source !== choice.id && ctrl.setSource(choice.id)}
                                disabled={busy}
                                aria-pressed={source === choice.id}
                                className={`px-3 py-1 text-xs font-medium ${source === choice.id ? 'bg-accent-subtle text-accent' : 'bg-surface-0 text-text-secondary hover:text-text-primary'}`}
                            >
                                {choice.label}
                            </button>
                        ))}
                    </div>
                    {counts && <span>{faces(counts.total)} were removed.</span>}
                </div>
                <p className="text-xs text-text-tertiary">
                    These boxes were removed as "not a face". Only the place of each box is kept, so a rescan does not find the same hand or flower again; nothing here is used
                    for matching or searching. Restore deletes the removed face and scans its photo again: the face is found again with a new description and returns to Review
                    Needed. The old description cannot come back.
                </p>
            </div>

            <SelectionToolbar
                selectedCount={selectedIds.size}
                summary={`showing ${format(tiles.length)} of ${format(ctrl.total)}`}
                onSelectAll={ctrl.selectAllLoaded}
                onSelectNone={ctrl.selectNone}
            />

            {tiles.length === 0 && !ctrl.loading && (
                <div className="text-center text-sm text-text-tertiary py-12">No faces have been removed{source === 'all' ? '' : ' by this choice'}.</div>
            )}

            <div className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(120px,1fr))] select-none">
                {tiles.map(tile => (
                    <RemovedTileView key={tile.faceId} tile={tile} selected={selectedIds.has(tile.faceId)} onToggle={ctrl.toggle} onViewPhoto={onViewPhoto} />
                ))}
            </div>

            {ctrl.hasMore && <LoadMoreControls loading={ctrl.loading} onLoadMore={ctrl.loadMore} onLoadMoreAndSelect={ctrl.loadMoreAndSelect} />}

            <FloatingActionBar selectedCount={selectedIds.size} onClearSelection={ctrl.selectNone}>
                <FloatingActionButton label="Restore" icon={<Undo2Icon className="w-4 h-4" />} onClick={() => setAsking(true)} disabled={busy} variant="primary" />
            </FloatingActionBar>
            <FloatingBarClearance active={selectedIds.size > 0} />

            <ConfirmationModal
                open={asking}
                onOpenChange={setAsking}
                title="Restore removed faces"
                description={`Restore ${faces(selectedIds.size)}? Their photos are scanned again and the faces are found again with new descriptions; they return to Review Needed. The old description cannot come back.`}
                confirmLabel="Restore"
                onConfirm={async () => {
                    setAsking(false)
                    await ctrl.restoreSelected()
                }}
            />
        </div>
    )
}
