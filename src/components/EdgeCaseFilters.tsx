import { ArchiveIcon, TriangleAlertIcon, UserIcon } from 'lucide-react'
import type { CheckView } from './Check'


export type EdgeCaseFilterType = 'unnamed' | 'ungroupable' | 'setaside' | 'background' | 'check' | 'profile'

type FilterColor = 'indigo' | 'gray' | 'red' | 'amber' | 'orange' | 'sky' | 'rose' | 'violet'

// Written out in full: Tailwind only generates the classes it can read in the source, so `bg-${color}-500/10` produced nothing.
const ACTIVE_CLASSES: Record<FilterColor, { tab: string; badge: string }> = {
    indigo: { tab: 'bg-accent-subtle text-accent ring-1 ring-accent/50 shadow-lg shadow-accent/10', badge: 'bg-accent-subtle text-accent' },
    gray: { tab: 'bg-surface-3/10 text-text-secondary ring-1 ring-border-strong/50 shadow-lg shadow-border/10', badge: 'bg-surface-3/20 text-text-secondary' },
    red: { tab: 'bg-danger/10 text-danger ring-1 ring-danger/50 shadow-lg shadow-danger/10', badge: 'bg-danger/20 text-danger' },
    amber: { tab: 'bg-warning/10 text-warning ring-1 ring-warning/50 shadow-lg shadow-warning/10', badge: 'bg-warning/20 text-warning' },
    orange: { tab: 'bg-warning/10 text-warning ring-1 ring-warning/50 shadow-lg shadow-warning/10', badge: 'bg-warning/20 text-warning' },
    sky: { tab: 'bg-info/10 text-info ring-1 ring-info/50 shadow-lg shadow-info/10', badge: 'bg-info/20 text-info' },
    rose: { tab: 'bg-danger/10 text-danger ring-1 ring-danger/50 shadow-lg shadow-danger/10', badge: 'bg-danger/20 text-danger' },
    violet: { tab: 'bg-accent-subtle text-accent ring-1 ring-accent/50 shadow-lg shadow-accent/10', badge: 'bg-accent-subtle text-accent' },
}

interface EdgeCaseFiltersProps {
    activeFilter: EdgeCaseFilterType
    onFilterChange: (filter: EdgeCaseFilterType) => void
    /** Opens Check on one reason (the notes under Review Needed point to them). */
    onOpenCheck?: (view: CheckView) => void
    counts: {
        unnamed: number
        ungroupable: number
        /** Faces set aside: ignored plus removed. Undefined until both lists are known, so the tab shows a dash and not a false zero. */
        setaside?: number
        background: number
        /** Faces to check: unsure detections, pictures and doubtful faces. Undefined until all three lists are known, so the tab shows a dash and not a false zero. */
        check?: number
        /** Undefined until the turned-face search has run (it starts when the tab is opened), so the tab shows a dash and not a false zero. */
        profile?: number
        /** Faces Review Needed leaves out because the Not a Face? list holds them. */
        hidden?: number
        /** Faces Review Needed leaves out because the Pictures? list holds them. */
        hiddenPictures?: number
    }
    className?: string
}

export default function EdgeCaseFilters({ activeFilter, onFilterChange, onOpenCheck, counts, className = '' }: EdgeCaseFiltersProps) {
    const filters: { id: EdgeCaseFilterType; label: string; title?: string; icon: JSX.Element; color: FilterColor }[] = [
        {
            id: 'unnamed',
            label: 'Review Needed',
            color: 'indigo',
            icon: (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
            )
        },
        {
            id: 'ungroupable',
            label: 'Ungroupable',
            color: 'gray',
            icon: (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.384-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
                </svg>
            )
        },
        {
            id: 'setaside',
            label: 'Set aside',
            title: 'Faces you ignored or removed as "not a face". They can be restored',
            color: 'red',
            icon: (
                <ArchiveIcon className="w-4 h-4" />
            )
        },
        {
            id: 'background',
            label: 'Background',
            color: 'amber',
            icon: (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                </svg>
            )
        },
        {
            id: 'check',
            label: 'Check',
            title: 'Faces that may not be faces: unsure detections, pictures of faces and doubtful faces (suggestions only; you decide)',
            color: 'orange',
            icon: (
                <TriangleAlertIcon className="w-4 h-4" />
            )
        },
        {
            id: 'profile',
            label: 'Turned faces',
            title: 'Faces seen from the side, with the person whose turned faces they resemble (suggestions only; you decide)',
            color: 'sky',
            icon: (
                <UserIcon className="w-4 h-4" />
            )
        }
    ]

    const hidden = counts.hidden ?? 0
    const hiddenPictures = counts.hiddenPictures ?? 0

    return (
        <div className="space-y-2">
            <div className={`flex items-center gap-2 p-1 bg-surface-0/50 backdrop-blur rounded-xl border border-border ${className}`}>
                {filters.map(filter => {
                    const isActive = activeFilter === filter.id
                    const known = (filter.id !== 'profile' || counts.profile !== undefined) && (filter.id !== 'setaside' || counts.setaside !== undefined) && (filter.id !== 'check' || counts.check !== undefined)
                    const count = counts[filter.id] || 0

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
                                {known ? count : '–'}
                            </span>
                        </button>
                    )
                })}
            </div>
            {activeFilter === 'unnamed' && hidden > 0 && (
                <div className="flex items-center justify-between gap-3 bg-warning/10 border border-warning/30 rounded-xl px-4 py-2 text-sm text-warning">
                    <span>
                        {hidden.toLocaleString('en-US')} {hidden === 1 ? 'face is' : 'faces are'} not shown here because {hidden === 1 ? 'it is' : 'they are'} in Check (faces turned 45° or more are never hidden).
                    </span>
                    <button onClick={() => onOpenCheck?.('unsure')} className="shrink-0 font-medium text-warning hover:text-text-primary">Review them in Check</button>
                </div>
            )}
            {activeFilter === 'unnamed' && hiddenPictures > 0 && (
                <div className="flex items-center justify-between gap-3 bg-danger/10 border border-danger/30 rounded-xl px-4 py-2 text-sm text-danger">
                    <span>
                        {hiddenPictures.toLocaleString('en-US')} possible {hiddenPictures === 1 ? 'picture is' : 'pictures are'} not shown here because the vision model finds {hiddenPictures === 1 ? 'it' : 'them'} to be only a picture of a face.
                    </span>
                    <button onClick={() => onOpenCheck?.('pictures')} className="shrink-0 font-medium text-danger hover:text-text-primary">Review them in Check</button>
                </div>
            )}
        </div>
    )
}
