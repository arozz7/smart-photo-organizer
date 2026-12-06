import type { ReactNode } from 'react'

export type Tone = 'good' | 'busy' | 'warn' | 'bad'

/** A state is shown as a symbol, words and a colour, never as colour alone. */
const TONES: Record<Tone, { symbol: string; color: string }> = {
    good: { symbol: '✓', color: 'text-success' },
    busy: { symbol: '●', color: 'text-info' },
    warn: { symbol: '!', color: 'text-warning' },
    bad: { symbol: '✗', color: 'text-danger' },
}

export function StatusRow({ label, tone, title, children }: { label: string; tone?: Tone; title?: string; children: ReactNode }) {
    return (
        <div className="flex justify-between gap-3">
            <span className="text-text-secondary shrink-0">{label}</span>
            <span className={`min-w-0 text-right ${tone ? TONES[tone].color : 'text-text-primary'}`} title={title}>
                {tone && <span aria-hidden="true">{TONES[tone].symbol} </span>}
                {children}
            </span>
        </div>
    )
}

export function StatusSection({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div>
            <h4 className="text-xs font-semibold text-text-tertiary uppercase tracking-wider mb-2">{title}</h4>
            <div className="space-y-1">{children}</div>
        </div>
    )
}
