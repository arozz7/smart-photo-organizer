/**
 * The controls the suggestion lists (Not a Face?, Turned faces, Pictures?) share for choosing many faces: a toolbar that stays in view while the
 * user scrolls, Load More with "Load more and select", and room under the list for the floating action bar.
 */

interface SelectionToolbarProps {
    selectedCount: number
    /** What is shown, e.g. "showing 100 of 900". */
    summary: string
    onSelectAll: () => void
    onSelectNone: () => void
    /** Extra words after the summary (a note about what Select all skips). */
    note?: string
}

export function SelectionToolbar({ selectedCount, summary, onSelectAll, onSelectNone, note }: SelectionToolbarProps) {
    return (
        <div data-testid="selection-toolbar" className="sticky top-0 z-10 flex justify-between items-center gap-4 bg-surface-0/95 backdrop-blur p-4 rounded-xl border border-border/50">
            <div className="text-sm text-text-secondary">
                {selectedCount} selected · {summary}
                {note && <span className="text-text-tertiary"> · {note}</span>}
                <span className="text-text-tertiary"> · Shift+click selects a range</span>
            </div>
            <div className="flex gap-3 shrink-0">
                <button onClick={onSelectAll} title="Select all loaded faces (Ctrl+A)" className="text-xs text-accent">Select all loaded</button>
                <button onClick={onSelectNone} title="Clear the selection (Esc)" className="text-xs text-text-tertiary hover:text-text-secondary">Deselect</button>
            </div>
        </div>
    )
}

interface LoadMoreControlsProps {
    loading: boolean
    onLoadMore: () => void
    onLoadMoreAndSelect: () => void
}

export function LoadMoreControls({ loading, onLoadMore, onLoadMoreAndSelect }: LoadMoreControlsProps) {
    return (
        <div className="flex justify-center gap-3 mt-8">
            <button onClick={onLoadMore} disabled={loading} className="px-6 py-2 bg-surface-1 hover:bg-surface-3 rounded-full text-sm font-medium transition-colors disabled:opacity-50">Load More</button>
            <button
                onClick={onLoadMoreAndSelect}
                disabled={loading}
                title="Load the next page and select its faces (L)"
                className="px-6 py-2 bg-accent-subtle hover:bg-accent-subtle text-accent rounded-full text-sm font-medium transition-colors disabled:opacity-50"
            >
                Load more and select
            </button>
        </div>
    )
}

/** Empty space at the end of a list while the floating action bar is shown, so the bar never covers the last controls. */
export function FloatingBarClearance({ active }: { active: boolean }) {
    return active ? <div data-testid="bar-clearance" className="h-24" aria-hidden="true" /> : null
}
