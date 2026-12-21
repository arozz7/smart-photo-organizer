import { useState, type CSSProperties, type Ref } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { BanIcon, EyeIcon, UserIcon } from 'lucide-react'
import FaceThumbnail from './FaceThumbnail'
import { FloatingActionBar, FloatingActionButton } from './FloatingActionBar'
import { buttonDanger, buttonSecondary } from './ui/buttonStyles'
import type { SingleFace, SingleFacesController } from '../hooks/useSingleFaces'

interface SingleFacesProps {
    ctrl: SingleFacesController
    containerRef: Ref<HTMLDivElement>
    gridStyle: CSSProperties
    onName: (faces: SingleFace[]) => void
    onViewPhoto: (photoId: number) => void
}

const thumbnail = (face: SingleFace, className: string) => (
    <FaceThumbnail
        src={`local-resource://${encodeURIComponent(face.file_path || '')}`}
        fallbackSrc={`local-resource://${encodeURIComponent(face.preview_cache_path || face.file_path || '')}`}
        box={face.box}
        originalImageWidth={face.width}
        useServerCrop={true}
        className={className}
    />
)

/**
 * Edge Cases > Review > Single faces: faces without a group. Faces the background check marks as likely background come first, with a label, and one button
 * ignores all of them after a confirmation that shows a few of them. Ignoring can be undone in Set aside > Ignored; nothing here is deleted.
 */
export default function SingleFaces({ ctrl, containerRef, gridStyle, onName, onViewPhoto }: SingleFacesProps) {
    const [confirming, setConfirming] = useState(false)
    const likely = ctrl.likelyCount

    return (
        <div className="space-y-4">
            <div className="bg-surface-1/30 p-4 rounded-xl border border-border/50 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-sm text-text-secondary">
                        {ctrl.total.toLocaleString('en-US')} {ctrl.total === 1 ? 'face has' : 'faces have'} no group. {ctrl.selected.size} selected.
                        {ctrl.checking && <span className="ml-2 text-text-tertiary">Looking for faces that are only in the background…</span>}
                    </div>
                    <div className="flex items-center gap-3">
                        <button onClick={ctrl.selectAllLoaded} className="text-xs text-accent">Select All Loaded</button>
                        <button onClick={ctrl.clearSelection} className="text-xs text-text-tertiary hover:text-text-secondary">Deselect</button>
                        {likely !== undefined && likely > 0 && (
                            <button disabled={ctrl.busy} onClick={() => setConfirming(true)} className={buttonDanger}>
                                Ignore all likely background faces ({likely.toLocaleString('en-US')})
                            </button>
                        )}
                    </div>
                </div>
                <p className="text-xs text-text-tertiary">
                    “Likely background” faces appear in few photos and look unlike every person you named. Check a few before you ignore them all; Set aside &gt; Ignored brings them back.
                </p>
            </div>

            {ctrl.faces.length === 0 && !ctrl.checking && (
                <div className="text-center text-sm text-text-tertiary py-12">No single faces to review.</div>
            )}

            <div ref={containerRef} style={gridStyle}>
                {ctrl.faces.map(face => {
                    const isSelected = ctrl.selected.has(face.id)
                    return (
                        <div
                            key={face.id}
                            className={`aspect-square rounded-lg overflow-hidden border-2 cursor-pointer relative group transition-colors ${isSelected ? 'border-accent' : 'border-border hover:border-border-strong'}`}
                            onClick={() => ctrl.toggle(face.id)}
                        >
                            {thumbnail(face, `w-full h-full object-cover ${isSelected ? 'opacity-80' : ''}`)}
                            {face.likelyBackground && (
                                <div className="absolute top-1 left-1 bg-scrim backdrop-blur rounded px-1.5 py-0.5 text-[11px] text-warning">likely background</div>
                            )}
                            {isSelected && <div className="absolute inset-0 bg-accent/30 flex items-center justify-center">✓</div>}
                            <button
                                className="absolute bottom-1 right-1 p-1 bg-scrim text-text-primary rounded-full opacity-0 group-hover:opacity-100 transition hover:bg-accent-hover z-20 shadow-lg"
                                title="View Original Photo"
                                onClick={(event) => { event.stopPropagation(); onViewPhoto(face.photo_id) }}
                            >
                                <EyeIcon className="w-3 h-3" />
                            </button>
                        </div>
                    )
                })}
            </div>

            {ctrl.hasMore && (
                <div className="flex justify-center mt-8">
                    <button onClick={ctrl.loadMore} className="px-6 py-2 bg-surface-1 hover:bg-surface-3 rounded-full text-sm font-medium transition-colors">Load More</button>
                </div>
            )}

            {ctrl.selected.size > 0 && (
                <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 animate-fade-in-up">
                    <FloatingActionBar selectedCount={ctrl.selected.size} onClearSelection={ctrl.clearSelection}>
                        <FloatingActionButton label="Name" icon={<UserIcon className="w-4 h-4" />} onClick={() => onName(ctrl.selectedFaces)} />
                        <div className="h-4 w-px bg-surface-2 mx-2" />
                        <FloatingActionButton label="Ignore" icon={<BanIcon className="w-4 h-4" />} onClick={ctrl.ignoreSelected} variant="danger" />
                    </FloatingActionBar>
                </div>
            )}

            <Dialog.Root open={confirming} onOpenChange={setConfirming}>
                <Dialog.Portal>
                    <Dialog.Overlay className="fixed inset-0 bg-scrim z-toast" />
                    <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[90vw] max-w-md bg-surface-2 border border-border p-6 rounded-xl shadow-2xl z-toast">
                        <Dialog.Title className="text-xl font-bold text-text-primary mb-2">Ignore likely background faces</Dialog.Title>
                        <Dialog.Description className="text-text-secondary mb-4 leading-relaxed">
                            Ignore {(likely ?? 0).toLocaleString('en-US')} faces that look like people in the background? Some of them:
                        </Dialog.Description>
                        <div className="grid grid-cols-6 gap-2 mb-4">
                            {ctrl.likelySamples.map(face => (
                                <div key={face.id} className="aspect-square rounded overflow-hidden border border-border">{thumbnail(face, 'w-full h-full object-cover')}</div>
                            ))}
                        </div>
                        <p className="text-xs text-text-tertiary mb-6">Nothing is deleted. Set aside &gt; Ignored brings them back.</p>
                        <div className="flex justify-end gap-3">
                            <Dialog.Close asChild><button className={buttonSecondary}>Cancel</button></Dialog.Close>
                            <button className={buttonDanger} onClick={() => { setConfirming(false); void ctrl.ignoreAllLikely() }}>Ignore {(likely ?? 0).toLocaleString('en-US')} faces</button>
                        </div>
                    </Dialog.Content>
                </Dialog.Portal>
            </Dialog.Root>
        </div>
    )
}
