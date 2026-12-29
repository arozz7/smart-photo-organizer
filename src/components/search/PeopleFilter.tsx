interface PeopleFilterProps {
    selected: number[]
    people: { id: number; name: string; face_count: number }[]
    onChange: (ids: number[]) => void
}

/** Choose one or several people; a photo has to show all of them. */
export default function PeopleFilter({ selected, people, onChange }: PeopleFilterProps) {
    const nameOf = (id: number) => people.find(p => p.id === id)?.name ?? 'Person'

    return (
        <div>
            <label htmlFor="people-filter" className="block text-xs text-text-secondary mb-1">People</label>
            {selected.length > 0 && (
                <div className="flex flex-wrap gap-1 mb-1">
                    {selected.map(id => (
                        <span key={id} className="inline-flex items-center gap-1 bg-accent-subtle text-accent text-xs px-2 py-0.5 rounded-full">
                            {nameOf(id)}
                            <button aria-label={`Remove ${nameOf(id)}`} onClick={() => onChange(selected.filter(s => s !== id))}>x</button>
                        </span>
                    ))}
                </div>
            )}
            <select
                id="people-filter"
                value=""
                disabled={selected.length >= 10}
                onChange={e => e.target.value && onChange([...selected, Number(e.target.value)])}
                className="w-full bg-surface-2 text-text-primary text-sm rounded px-2 py-1 border border-border-strong focus:border-accent focus:outline-none"
            >
                <option value="">{selected.length > 0 ? 'Add another person' : 'Any'}</option>
                {people.filter(p => !selected.includes(p.id)).map(p => (
                    <option key={p.id} value={p.id}>{`${p.name} (${p.face_count})`}</option>
                ))}
            </select>
            {selected.length > 1 && <p className="text-[11px] text-text-tertiary leading-tight">Photos showing all of them.</p>}
        </div>
    )
}
