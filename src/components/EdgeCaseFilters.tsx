import { ArchiveIcon, TriangleAlertIcon, UsersIcon } from 'lucide-react'

/** The three questions of Edge Cases: who is this (Review), is this a face (Check), what did I put aside (Set aside). */
export type EdgeCaseFilterType = 'review' | 'check' | 'setaside'

type FilterColor = 'indigo' | 'red' | 'orange'

// Written out in full: Tailwind only generates the classes it can read in the source, so `bg-${color}-500/10` produced nothing.
const ACTIVE_CLASSES: Record<FilterColor, { tab: string; badge: string }> = {
    indigo: { tab: 'bg-accent-subtle text-accent ring-1 ring-accent/50 shadow-lg shadow-accent/10', badge: 'bg-accent-subtle text-accent' },
    red: { tab: 'bg-danger/10 text-danger ring-1 ring-danger/50 shadow-lg shadow-danger/10', badge: 'bg-danger/20 text-danger' },
    orange: { tab: 'bg-warning/10 text-warning ring-1 ring-warning/50 shadow-lg shadow-warning/10', badge: 'bg-warning/20 text-warning' },
}

interface EdgeCaseFiltersProps {
    activeFilter: EdgeCaseFilterType
    onFilterChange: (filter: EdgeCaseFilterType) => void
    counts: {
        /** Faces that still need a name. */
        review: number
        /** Faces set aside: ignored plus removed. Undefined until both lists are known, so the tab shows a dash and not a false zero. */
        setaside?: number
        /** Faces to check: unsure detections, pictures and doubtful faces. Undefined until all three lists are known, so the tab shows a dash and not a false zero. */
        check?: number
    }
    className?: string
}

export default function EdgeCaseFilters({ activeFilter, onFilterChange, counts, className = '' }: EdgeCaseFiltersProps) {
    const filters: { id: EdgeCaseFilterType; label: string; title: string; icon: JSX.Element; color: FilterColor }[] = [
        {
            id: 'review',
            label: 'Review',
            title: 'Faces that still need a name: groups, single faces and turned faces',
            color: 'indigo',
            icon: <UsersIcon className="w-4 h-4" />
        },
        {
            id: 'check',
            label: 'Check',
            title: 'Faces that may not be faces: unsure detections, pictures of faces, doubtful faces and whole groups (suggestions only; you decide)',
            color: 'orange',
            icon: <TriangleAlertIcon className="w-4 h-4" />
        },
        {
            id: 'setaside',
            label: 'Set aside',
            title: 'Faces you ignored or removed as "not a face". They can be restored',
            color: 'red',
            icon: <ArchiveIcon className="w-4 h-4" />
        }
    ]

    return (
        <div className="space-y-2">
            <div className={`flex items-center gap-2 p-1 bg-surface-0/50 backdrop-blur rounded-xl border border-border ${className}`}>
                {filters.map(filter => {
                    const isActive = activeFilter === filter.id
                    const count = counts[filter.id]

                    return (
                        <button
                            key={filter.id}
                            onClick={() => onFilterChange(filter.id)}
                            title={filter.title}
                            className={`
                                relative flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition
                                ${isActive
                                    ? ACTIVE_CLASSES[filter.color].tab
                                    : 'text-text-secondary hover:text-text-primary hover:bg-surface-2'
                                }
                            `}
                        >
                            {filter.icon}
                            <span>{filter.label}</span>
                            <span className={`
                                px-1.5 py-0.5 rounded-full text-[11px] font-bold min-w-[20px] text-center
                                ${isActive
                                    ? ACTIVE_CLASSES[filter.color].badge
                                    : 'bg-surface-1 text-text-tertiary group-hover:bg-surface-3'
                                }
                            `}>
                                {count === undefined ? '–' : count}
                            </span>
                        </button>
                    )
                })}
            </div>
        </div>
    )
}
