/** Where the last scanned photo's time went: loading it, finding faces, describing it. */
export function TimeSplitBar({ load, faces, tags }: { load: number; faces: number; tags: number }) {
    const parts = [
        { name: 'Load and decode', ms: load, color: 'bg-info' },
        { name: 'Faces', ms: faces, color: 'bg-warning' },
        { name: 'Tags', ms: tags, color: 'bg-info' },
    ]

    return (
        <figure className="space-y-2">
            <figcaption className="text-xs text-text-secondary">Where the last photo’s time went</figcaption>
            <div className="flex h-2 gap-0.5 rounded-full overflow-hidden" aria-hidden="true">
                {parts.filter(part => part.ms > 0).map(part => (
                    <div
                        key={part.name}
                        data-part={part.name}
                        title={`${part.name}: ${part.ms.toFixed(0)} ms`}
                        className={part.color}
                        style={{ flexGrow: part.ms, flexBasis: 0 }}
                    />
                ))}
            </div>
            <ul className="space-y-1 text-xs">
                {parts.map(part => (
                    <li key={part.name} className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-sm ${part.color}`} aria-hidden="true" />
                        <span className="text-text-secondary">{part.name}</span>
                        <span className="ml-auto text-text-primary tabular-nums">{part.ms.toFixed(0)} ms</span>
                    </li>
                ))}
            </ul>
        </figure>
    )
}
