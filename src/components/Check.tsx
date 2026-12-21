import type { ReactNode } from 'react'

export type CheckView = 'unsure' | 'pictures' | 'doubtful' | 'groups'

interface CheckProps {
    view: CheckView
    onViewChange: (view: CheckView) => void
    /** Each count is undefined until its list has loaded: shown as a dash, not as a false zero. */
    counts: Record<CheckView, number | undefined>
    /** Faces Review leaves out because the lists here hold them; the note is shown only when there are some. */
    hiddenFromReview?: number
    /** The open list. */
    children: ReactNode
}

const CHOICES: { id: CheckView; label: string; title: string }[] = [
    { id: 'unsure', label: 'Unsure detections', title: 'Boxes the detector was unsure about (suggestions only; you decide)' },
    { id: 'pictures', label: 'Look like pictures', title: 'Faces that look like only a picture of a face: a billboard, poster, framed photo or screen (suggestions only; you decide)' },
    { id: 'doubtful', label: 'Doubtful, already named', title: 'Faces already assigned to a person where the vision model finds no clear face: an animal, an object, a hand or a picture (suggestions only; you decide)' },
    { id: 'groups', label: 'Whole groups', title: 'Review Needed groups where most faces look like non-faces: ignore or remove a whole group at once (you decide)' },
]

const count = (value: number | undefined) => (value === undefined ? '–' : value.toLocaleString('en-US'))

/** Edge Cases, "Check": faces that may not be faces, as one switch between the reasons they were flagged. Nothing changes until the user chooses. */
export default function Check({ view, onViewChange, counts, hiddenFromReview = 0, children }: CheckProps) {
    return (
        <div className="space-y-4">
            <div className="flex rounded-lg overflow-hidden border border-border w-fit" role="group" aria-label="Why a face is checked">
                {CHOICES.map(choice => (
                    <button
                        key={choice.id}
                        title={choice.title}
                        aria-pressed={view === choice.id}
                        onClick={() => view !== choice.id && onViewChange(choice.id)}
                        className={`px-4 py-1.5 text-sm font-medium ${view === choice.id ? 'bg-warning/20 text-warning' : 'bg-surface-0 text-text-secondary hover:text-text-primary'}`}
                    >
                        {choice.label} ({count(counts[choice.id])})
                    </button>
                ))}
            </div>
            {hiddenFromReview > 0 && (
                <p className="text-xs text-text-tertiary">
                    {hiddenFromReview.toLocaleString('en-US')} {hiddenFromReview === 1 ? 'face is' : 'faces are'} kept out of Review while they are listed here (faces turned 45° or more are never kept out).
                </p>
            )}
            {children}
        </div>
    )
}
