/** A thin bar showing how much of a job is done. */
export function ProgressBar({ label, done, total }: { label: string; done: number; total: number }) {
    return (
        <div
            role="progressbar"
            aria-label={label}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
            className="h-2 rounded-full bg-gray-700 overflow-hidden"
        >
            <div
                className="h-full w-full origin-left bg-blue-500 transition-transform duration-200 motion-reduce:transition-none"
                style={{ transform: `scaleX(${total > 0 ? done / total : 0})` }}
            />
        </div>
    )
}
