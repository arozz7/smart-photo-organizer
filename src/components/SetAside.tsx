import type { ReactNode } from 'react'

export type SetAsideView = 'ignored' | 'removed'

interface SetAsideProps {
    view: SetAsideView
    onViewChange: (view: SetAsideView) => void
    ignoredCount: number
    /** Undefined until the Removed list has loaded: shown as a dash, not as a false zero. */
    removedCount: number | undefined
    /** The open list. */
    children: ReactNode
}

const count = (value: number | undefined) => (value === undefined ? '–' : value.toLocaleString('en-US'))

/** Edge Cases, "Set aside": the faces the user threw out, as one switch between the ignored faces and the removed ones. */
export default function SetAside({ view, onViewChange, ignoredCount, removedCount, children }: SetAsideProps) {
    const choices: { id: SetAsideView; label: string; value: number | undefined; title: string }[] = [
        { id: 'ignored', label: 'Ignored', value: ignoredCount, title: 'Faces you ignored and faces the background check rejected. Restore puts them back in Review Needed.' },
        { id: 'removed', label: 'Removed', value: removedCount, title: 'Faces removed as "not a face": only their place in the photo is kept. They can be restored (the photo is scanned again).' },
    ]

    return (
        <div className="space-y-4">
            <div className="flex rounded-lg overflow-hidden border border-border w-fit" role="group" aria-label="Faces set aside">
                {choices.map(choice => (
                    <button
                        key={choice.id}
                        title={choice.title}
                        aria-pressed={view === choice.id}
                        onClick={() => view !== choice.id && onViewChange(choice.id)}
                        className={`px-4 py-1.5 text-sm font-medium ${view === choice.id ? 'bg-accent-subtle text-accent' : 'bg-surface-0 text-text-secondary hover:text-text-primary'}`}
                    >
                        {choice.label} ({count(choice.value)})
                    </button>
                ))}
            </div>
            {children}
        </div>
    )
}
