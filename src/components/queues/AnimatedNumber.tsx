import NumberFlow from '@number-flow/react'
import { usePageVisible } from '../../hooks/usePageVisible'

/**
 * A count whose digits roll when it changes (still with reduced motion, or while the window is hidden). Screen readers
 * get the plain text.
 */
export function AnimatedNumber({ value, suffix = '' }: { value: number; suffix?: string }) {
    const visible = usePageVisible()

    return (
        <span>
            <span className="sr-only">{value.toLocaleString('en-US') + suffix}</span>
            <span aria-hidden="true" className="tabular-nums">
                <NumberFlow value={value} suffix={suffix} locales="en-US" animated={visible} />
            </span>
        </span>
    )
}
