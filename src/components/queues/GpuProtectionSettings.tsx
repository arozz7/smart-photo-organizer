import { useAI } from '../../context/AIContext'

/** How many photos to scan before a break, and how long the break is. */
export function GpuProtectionSettings() {
    const { queueConfig, setQueueConfig } = useAI()

    const handleBatchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = parseInt(e.target.value) || 0
        setQueueConfig({ ...queueConfig, batchSize: val })
    }

    const handleCooldownChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const val = parseInt(e.target.value) || 0
        setQueueConfig({ ...queueConfig, cooldownSeconds: val })
    }

    return (
        <div className="space-y-4 pt-4 border-t border-border">
            <h4 className="font-medium text-text-primary flex items-center gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-accent" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M11.3 1.046A1 1 0 0112 2v5h4a1 1 0 01.82 1.573l-7 10A1 1 0 018 18v-5H4a1 1 0 01-.82-1.573l7-10a1 1 0 011.12-.38z" clipRule="evenodd" />
                </svg>
                GPU Protection
            </h4>

            <div className="grid grid-cols-2 gap-4">
                <div>
                    <label className="block text-xs text-text-secondary mb-1">Batch Size (Photos)</label>
                    <input
                        type="number"
                        value={queueConfig.batchSize}
                        onChange={handleBatchChange}
                        className="w-full bg-surface-0 border border-border rounded px-3 py-2 text-text-primary focus:border-accent focus:outline-none"
                        placeholder="0 (Unlimited)"
                    />
                    <p className="text-[11px] text-text-tertiary mt-1">Set to 0 for continuous.</p>
                </div>
                <div>
                    <label className="block text-xs text-text-secondary mb-1">Cooldown (Seconds)</label>
                    <input
                        type="number"
                        value={queueConfig.cooldownSeconds}
                        onChange={handleCooldownChange}
                        className="w-full bg-surface-0 border border-border rounded px-3 py-2 text-text-primary focus:border-accent focus:outline-none"
                    />
                </div>
            </div>
        </div>
    )
}
