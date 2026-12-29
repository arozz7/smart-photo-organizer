import { useEffect, useState } from 'react'

/** The "Describe the photo" box. Searches on Enter or the button, not on every letter. */
export default function DescriptionSearch({ value, onSearch }: { value: string; onSearch: (description: string) => void }) {
    const [draft, setDraft] = useState(value)
    // Follows a change made elsewhere (chip removed, album opened) without remounting, so the box keeps the focus.
    useEffect(() => setDraft(value), [value])

    return (
        <form
            className="px-3 py-3 border-b border-border space-y-1"
            onSubmit={e => {
                e.preventDefault()
                onSearch(draft.trim())
            }}
        >
            <label htmlFor="describe-photo" className="block text-xs text-text-secondary">Describe the photo</label>
            <div className="flex gap-1">
                <input
                    id="describe-photo"
                    type="text"
                    value={draft}
                    maxLength={300}
                    onChange={e => setDraft(e.target.value)}
                    placeholder="birthday cake outdoors"
                    className="flex-1 min-w-0 bg-surface-2 text-text-primary text-sm rounded px-2 py-1 border border-border-strong focus:border-accent focus:outline-none"
                />
                <button type="submit" className="bg-accent hover:bg-accent-hover text-accent-contrast text-sm px-2 rounded transition-colors">
                    Search
                </button>
            </div>
            <p className="text-[11px] text-text-tertiary leading-tight">Best matches come first. The filters below narrow them down.</p>
        </form>
    )
}
