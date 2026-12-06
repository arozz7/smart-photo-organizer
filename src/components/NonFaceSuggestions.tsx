import FaceThumbnail from './FaceThumbnail'
import { FloatingActionBar, FloatingActionButton } from './FloatingActionBar'
import { FloatingBarClearance, LoadMoreControls, SelectionToolbar } from './SelectionControls'
import { useSelectionShortcuts } from '../hooks/useSelectionShortcuts'
import type { ListMode, NonFaceSuggestionsController, NonFaceTile } from '../hooks/useNonFaceSuggestions'
import { describePose } from '../utils/nonFacePose'

const MODES: { mode: ListMode; label: string }[] = [
    { mode: 'detector', label: 'Detector score' },
    { mode: 'model', label: 'Model + detector' },
    { mode: 'check', label: 'Background check' },
]

const formatCount = (count: number) => count.toLocaleString('en-US')
const plural = (count: number) => `${formatCount(count)} ${count === 1 ? 'face' : 'faces'}`

interface TileProps {
    tile: NonFaceTile
    selected: boolean
    onToggle: (faceId: number, extend?: boolean) => void
    onViewPhoto: (photoId: number) => void
}

function SuggestionTile({ tile, selected, onToggle, onViewPhoto }: TileProps) {
    const pose = describePose(tile.yaw)
    const badge = tile.likelihood !== undefined ? `${Math.round(tile.likelihood)}%` : tile.score.toFixed(2)
    const details = [
        tile.likelihood !== undefined ? `${Math.round(tile.likelihood)}% likely not a face` : null,
        tile.modelScore !== undefined ? `model ${tile.modelScore.toFixed(2)}` : null,
        `Detector score ${tile.score.toFixed(2)}`,
        tile.quality !== null ? `quality ${tile.quality.toFixed(2)}` : null,
        tile.blur !== null ? `sharpness ${Math.round(tile.blur)}` : null,
    ]
    return (
        <div
            data-testid={`nonface-tile-${tile.faceId}`}
            title={details.filter(Boolean).join(', ')}
            onClick={(event) => onToggle(tile.faceId, event.shiftKey)}
            className={`aspect-square rounded-lg overflow-hidden border-2 cursor-pointer relative group ${selected ? 'border-danger' : 'border-transparent hover:border-border'}`}
        >
            <FaceThumbnail
                src={`local-resource://${encodeURIComponent(tile.filePath || '')}`}
                fallbackSrc={`local-resource://${encodeURIComponent(tile.previewPath || tile.filePath || '')}`}
                box={tile.box}
                originalImageWidth={tile.photoWidth ?? undefined}
                useServerCrop={true}
                className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
            />
            <div className="absolute top-1 right-1 bg-black/60 backdrop-blur rounded px-1.5 py-0.5 text-[10px] text-white/80 font-mono">{badge}</div>
            <div className={`absolute bottom-1 left-1 rounded px-1.5 py-0.5 text-[10px] font-mono backdrop-blur ${pose.turned ? 'bg-warning/80 text-surface-0' : 'bg-black/60 text-white/80'}`}>{pose.text}</div>
            {tile.quality !== null && <div className="absolute top-1 left-1 bg-black/60 backdrop-blur rounded px-1.5 py-0.5 text-[10px] text-white/80 font-mono">Q {tile.quality.toFixed(2)}</div>}
            {selected && <div className="absolute inset-0 bg-danger/20 flex items-center justify-center">✓</div>}
            <button
                className="absolute bottom-1 right-1 p-1 bg-black/50 text-white rounded-full opacity-0 group-hover:opacity-100 transition-all hover:bg-accent-hover z-20 shadow-lg"
                title="View Original Photo"
                onClick={(event) => {
                    event.stopPropagation()
                    onViewPhoto(tile.photoId)
                }}
            >
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
            </button>
        </div>
    )
}

interface NonFaceSuggestionsProps {
    ctrl: NonFaceSuggestionsController
    onViewPhoto: (photoId: number) => void
}

/**
 * Edge Cases, "Not a Face?": boxes the detector itself was unsure about, lowest score first, with the pose and quality of each.
 * Nothing is ignored until the user selects faces and chooses to; "Keep" tells the app these are faces, and the last ignore can be undone.
 */
export default function NonFaceSuggestions({ ctrl, onViewPhoto }: NonFaceSuggestionsProps) {
    const { overview, tiles, selectedIds, undoBatch, busy } = ctrl
    useSelectionShortcuts({
        selectAll: ctrl.selectAllLoaded,
        selectNone: ctrl.selectNone,
        loadMoreAndSelect: ctrl.loadMoreAndSelect,
        hasSelection: selectedIds.size > 0,
        canLoadMore: ctrl.hasMore && !ctrl.loading,
    })
    const current = overview?.current
    const detector = overview?.detector
    const model = overview?.model
    const fromCheck = overview?.mode === 'check'

    return (
        <div className="space-y-4">
            <div className="bg-surface-1/30 p-4 rounded-xl border border-border/50 space-y-3">
                <div className="flex flex-wrap items-center gap-3 text-sm text-text-secondary">
                    <div className="flex rounded-lg overflow-hidden border border-border" role="group" aria-label="Ranking">
                        {MODES.map(({ mode, label }) => (
                            <button
                                key={mode}
                                onClick={() => overview?.mode !== mode && ctrl.setMode(mode)}
                                disabled={!overview || busy}
                                aria-pressed={overview?.mode === mode}
                                className={`px-3 py-1 text-xs font-medium ${overview?.mode === mode ? 'bg-warning/20 text-warning' : 'bg-surface-0 text-text-secondary hover:text-text-primary'}`}
                            >
                                {mode === 'check' && overview ? `${label} (${formatCount(overview.checkSuggestions)})` : label}
                            </button>
                        ))}
                    </div>
                    {detector && (
                        <>
                            <label htmlFor="nonface-cutoff" className="text-text-secondary">Detector score below</label>
                            <select
                                id="nonface-cutoff"
                                value={String(detector.cutoff)}
                                disabled={busy}
                                onChange={(event) => ctrl.setCutoff(Number(event.target.value))}
                                className="bg-surface-0 border border-border rounded-lg px-2 py-1 text-sm text-text-primary"
                            >
                                {!detector.choices.some(choice => choice.cutoff === detector.cutoff) && current && (
                                    <option value={String(detector.cutoff)}>{detector.cutoff.toFixed(2)} ({plural(current.total)})</option>
                                )}
                                {detector.choices.map(choice => (
                                    <option key={choice.cutoff} value={String(choice.cutoff)}>{choice.cutoff.toFixed(2)} ({plural(choice.total)})</option>
                                ))}
                            </select>
                        </>
                    )}
                    {model && (
                        <>
                            <label htmlFor="nonface-likelihood" className="text-text-secondary">Likely not a face, at least</label>
                            <select
                                id="nonface-likelihood"
                                value={String(model.minLikelihood)}
                                disabled={busy}
                                onChange={(event) => ctrl.setLikelihood(Number(event.target.value))}
                                className="bg-surface-0 border border-border rounded-lg px-2 py-1 text-sm text-text-primary"
                            >
                                {!model.choices.some(choice => choice.likelihood === model.minLikelihood) && current && (
                                    <option value={String(model.minLikelihood)}>{model.minLikelihood}% ({plural(current.total)})</option>
                                )}
                                {model.choices.map(choice => (
                                    <option key={choice.likelihood} value={String(choice.likelihood)}>{choice.likelihood}% ({plural(choice.total)})</option>
                                ))}
                            </select>
                        </>
                    )}
                    {current && <span>{plural(current.total)} are suggested{fromCheck ? '' : ' at this cut-off'}.</span>}
                </div>
                {!fromCheck && <div className="flex items-start gap-2 text-sm text-text-secondary">
                    <input
                        id="nonface-hide"
                        type="checkbox"
                        checked={overview?.hideFromReview ?? true}
                        disabled={!overview || busy}
                        onChange={(event) => ctrl.setHideFromReview(event.target.checked)}
                        className="mt-1 accent-warning"
                    />
                    <div>
                        <label htmlFor="nonface-hide" className="cursor-pointer">Hide these faces from Review Needed</label>
                        {overview && (
                            <p className="text-xs text-text-secondary">
                                {overview.hideFromReview
                                    ? `${plural(overview.hiddenFromReview)} ${overview.hiddenFromReview === 1 ? 'is' : 'are'} hidden there and reviewed here.`
                                    : `${plural(overview.hideable)} would be hidden there.`}
                                {' '}Faces turned 45° or more stay in Review Needed. Keep sends a face back to Review Needed; nothing is ignored by hiding it.
                            </p>
                        )}
                    </div>
                </div>}
                {model && (
                    <p className="text-xs text-text-secondary">
                        The vision model has looked at {formatCount(model.checked)} of {formatCount(model.candidates)} uncertain faces; more appear here as the check runs
                        (Settings &gt; Database Management &gt; Check Uncertain Faces). The percentage is an estimate from the model's answer and the detector score,
                        fitted on the faces you reviewed; it leans against faces seen from the side, so look at the turned ones twice.
                    </p>
                )}
                <p className="text-xs text-text-tertiary">
                    {fromCheck
                        ? 'Faces the background check answered "not a face" for, lowest detector score first. It is often wrong about real faces, so they are not hidden from Review Needed and none was changed.'
                        : detector
                            ? 'The detector gives every box a confidence score; low scores are often dark blobs, backs of heads or hair, but also real faces that are turned, looking down, partly covered or blurry.'
                            : 'Faces the model answered "no clear face" for, most likely first. Real faces that are turned, looking down, partly covered or blurry can be in it too.'}
                    {' '}{current && current.turned > 0 && <span className="text-warning">{formatCount(current.turned)} of them are turned 45° or more.</span>}{' '}
                    Check the thumbnails: nothing is ignored until you choose, and Keep tells the app these are faces.
                </p>
            </div>

            {undoBatch && (
                <div className="flex items-center justify-between bg-accent-subtle border border-accent/30 rounded-xl px-4 py-2 text-sm text-accent">
                    <span>Ignored {plural(undoBatch.length)}. They are in the Ignored filter too.</span>
                    <button onClick={ctrl.undoLast} disabled={busy} className="font-medium text-accent hover:text-text-primary disabled:opacity-50">Undo</button>
                </div>
            )}

            <SelectionToolbar
                selectedCount={selectedIds.size}
                summary={`showing ${formatCount(tiles.length)} of ${formatCount(ctrl.total)}`}
                onSelectAll={ctrl.selectAllLoaded}
                onSelectNone={ctrl.selectNone}
            />

            {tiles.length === 0 && !ctrl.loading && (
                <div className="text-center text-sm text-text-tertiary py-12">{fromCheck ? 'No suggestions from the background check.' : 'No faces below this cut-off.'}</div>
            )}

            <div className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(120px,1fr))] select-none">
                {tiles.map(tile => (
                    <SuggestionTile key={tile.faceId} tile={tile} selected={selectedIds.has(tile.faceId)} onToggle={ctrl.toggle} onViewPhoto={onViewPhoto} />
                ))}
            </div>

            {ctrl.hasMore && (
                <LoadMoreControls loading={ctrl.loading} onLoadMore={ctrl.loadMore} onLoadMoreAndSelect={ctrl.loadMoreAndSelect} />
            )}

            <FloatingActionBar selectedCount={selectedIds.size} onClearSelection={ctrl.selectNone}>
                <FloatingActionButton label="Keep (these are faces)" onClick={ctrl.keepSelected} disabled={busy} variant="success" />
                <div className="h-4 w-px bg-surface-2" />
                <FloatingActionButton label="Ignore selected" onClick={ctrl.ignoreSelected} disabled={busy} variant="danger" />
            </FloatingActionBar>
            <FloatingBarClearance active={selectedIds.size > 0} />
        </div>
    )
}
