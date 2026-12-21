import { useState } from 'react'
import { BanIcon, Trash2Icon } from 'lucide-react'
import ClusterList from './ClusterList'
import ConfirmationModal from './ConfirmationModal'
import { FloatingActionBar, FloatingActionButton } from './FloatingActionBar'
import { FloatingBarClearance, SelectionToolbar } from './SelectionControls'
import type { JunkGroupsController } from '../hooks/useJunkGroups'
import type { Face } from '../types'

const SHARE_CHOICES = [0.5, 0.65, 0.8, 1]

const format = (count: number) => count.toLocaleString('en-US')
const faces = (count: number) => `${format(count)} ${count === 1 ? 'face' : 'faces'}`

interface JunkGroupsProps {
    ctrl: JunkGroupsController
    fetchFacesByIds: (ids: number[]) => Promise<Face[]>
}

/**
 * Edge Cases > Check > Whole groups: Review Needed groups where most faces look like non-faces (the detector was unsure, or the vision check found no clear
 * face; faces turned 45 degrees or more never count). Every face of a group is shown. Ignore acts at once (Set aside > Ignored undoes it);
 * Remove deletes the data for good and always asks first.
 */
export default function JunkGroups({ ctrl, fetchFacesByIds }: JunkGroupsProps) {
    const { controller, groups } = ctrl
    const selected = controller.selectedFaceIds
    const [removing, setRemoving] = useState<number[] | null>(null)

    return (
        <div className="space-y-4">
            <div className="bg-surface-1/30 p-4 rounded-xl border border-border/50 space-y-3">
                <div className="flex flex-wrap items-center gap-3 text-sm text-text-secondary">
                    <label htmlFor="junk-share">A group is listed when at least this share of its faces looks like non-faces</label>
                    <select
                        id="junk-share"
                        value={String(ctrl.minShare)}
                        disabled={ctrl.busy}
                        onChange={(event) => ctrl.setMinShare(Number(event.target.value))}
                        className="bg-surface-0 border border-border rounded-lg px-2 py-1 text-sm text-text-primary"
                    >
                        {SHARE_CHOICES.map(choice => <option key={choice} value={String(choice)}>{Math.round(choice * 100)}%</option>)}
                    </select>
                    {ctrl.ready && <span>{format(groups.length)} {groups.length === 1 ? 'group' : 'groups'}, {faces(ctrl.faceCount)} look like non-faces.</span>}
                </div>
                <p className="text-xs text-text-tertiary">
                    A face looks like a non-face when the detector was unsure of it or the vision check found no clear face. Faces turned 45° or more never count: real side views
                    often look like that. Every face of a group is shown, so check them before you act. Ignore can be undone in Set aside &gt; Ignored; Remove deletes the
                    data of the faces for good.
                </p>
            </div>

            {ctrl.ready === null && <div className="flex justify-center p-20"><div className="animate-spin h-8 w-8 border-4 border-accent rounded-full border-t-transparent" /></div>}
            {ctrl.ready === false && (
                <div className="text-center text-sm text-text-tertiary py-12">Open Review Needed once so the groups are made, then come back here.</div>
            )}
            {ctrl.ready && groups.length === 0 && (
                <div className="text-center text-sm text-text-tertiary py-12">No group has that many faces that look like non-faces.</div>
            )}

            {ctrl.ready && groups.length > 0 && (
                <>
                    <SelectionToolbar
                        selectedCount={selected.size}
                        summary={`showing ${format(controller.displayedClusters.length)} of ${format(groups.length)} groups`}
                        onSelectAll={() => controller.selectAll()}
                        onSelectNone={controller.clearSelection}
                    />
                    <ClusterList
                        clusters={controller.displayedClusters}
                        selectedFaceIds={selected}
                        toggleFace={controller.toggleFace}
                        toggleGroup={controller.toggleGroup}
                        fetchFacesByIds={fetchFacesByIds}
                        handleIgnoreGroup={ids => { void ctrl.ignoreFaces(ids) }}
                        handleRemoveGroup={ids => setRemoving(ids)}
                        hasMoreGroups={controller.hasMore}
                        remainingGroupCount={controller.remainingCount}
                        onLoadMore={controller.loadMore}
                        totalGroupCount={controller.filteredClusters.length}
                        focusedIndex={controller.focusedClusterIndex}
                    />
                </>
            )}

            <FloatingActionBar selectedCount={selected.size} onClearSelection={controller.clearSelection}>
                <FloatingActionButton label="Ignore" icon={<BanIcon className="w-4 h-4" />} onClick={() => { void ctrl.ignoreFaces([...selected]) }} disabled={ctrl.busy} />
                <FloatingActionButton label="Remove: not a face" icon={<Trash2Icon className="w-4 h-4" />} onClick={() => setRemoving([...selected])} disabled={ctrl.busy} variant="danger" />
            </FloatingActionBar>
            <FloatingBarClearance active={selected.size > 0} />

            <ConfirmationModal
                open={removing !== null}
                onOpenChange={(open) => { if (!open) setRemoving(null) }}
                title="Remove: not a face"
                description={`Remove ${faces(removing?.length ?? 0)}? Their data is deleted for good and this cannot be undone. Use Ignore instead if you might want them back.`}
                confirmLabel="Remove"
                variant="danger"
                onConfirm={async () => {
                    const ids = removing ?? []
                    setRemoving(null)
                    await ctrl.removeFaces(ids)
                }}
            />
        </div>
    )
}
