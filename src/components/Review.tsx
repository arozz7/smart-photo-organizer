import type { ReactNode } from 'react'

export type ReviewView = 'groups' | 'single' | 'turned'

interface ReviewProps {
    view: ReviewView
    onViewChange: (view: ReviewView) => void
    /** Each count is undefined until it is known: shown as a dash, not as a false zero. */
    counts: Record<ReviewView, number | undefined>
    /** The open list. */
    children: ReactNode
}

const CHOICES: { id: ReviewView; label: string; title: string }[] = [
    { id: 'groups', label: 'Groups', title: 'Faces that look alike, grouped so you can name a whole group at once' },
    { id: 'single', label: 'Single faces', title: 'Faces without a group, including faces that are likely only in the background' },
    { id: 'turned', label: 'Turned faces', title: 'Faces seen from the side, with the person whose turned faces they resemble (suggestions only; you decide)' },
]

const count = (value: number | undefined) => (value === undefined ? '–' : value.toLocaleString('en-US'))

/** Edge Cases, "Review": the faces that still need a name, as one switch between groups, single faces and turned faces. */
export default function Review({ view, onViewChange, counts, children }: ReviewProps) {
    return (
        <div className="space-y-4">
            <div className="flex rounded-lg overflow-hidden border border-border w-fit" role="group" aria-label="Which faces to review">
                {CHOICES.map(choice => (
                    <button
                        key={choice.id}
                        title={choice.title}
                        aria-pressed={view === choice.id}
                        onClick={() => view !== choice.id && onViewChange(choice.id)}
                        className={`px-4 py-1.5 text-sm font-medium ${view === choice.id ? 'bg-accent-subtle text-accent' : 'bg-surface-0 text-text-secondary hover:text-text-primary'}`}
                    >
                        {choice.label} ({count(counts[choice.id])})
                    </button>
                ))}
            </div>
            {children}
        </div>
    )
}
