import type { ReactNode } from 'react'

export type Tone = 'good' | 'busy' | 'warn' | 'bad'

/** A state is shown as a symbol, words and a colour, never as colour alone. */
const TONES: Record<Tone, { symbol: string; color: string }> = {
    good: { symbol: '✓', color: 'text-green-400' },
    busy: { symbol: '●', color: 'text-blue-400' },
    warn: { symbol: '!', color: 'text-amber-300' },
    bad: { symbol: '✗', color: 'text-red-400' },
}

export function StatusRow({ label, tone, title, children }: { label: string; tone?: Tone; title?: string; children: ReactNode }) {
    return (
        <div className="flex justify-between gap-3">
            <span className="text-gray-400 shrink-0">{label}</span>
            <span className={`min-w-0 text-right ${tone ? TONES[tone].color : 'text-gray-200'}`} title={title}>
                {tone && <span aria-hidden="true">{TONES[tone].symbol} </span>}
                {children}
            </span>
        </div>
    )
}

export function StatusSection({ title, children }: { title: string; children: ReactNode }) {
    return (
        <div>
            <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">{title}</h4>
            <div className="space-y-1">{children}</div>
        </div>
    )
}
