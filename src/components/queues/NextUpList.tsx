import { Virtuoso } from 'react-virtuoso'
import { useAI } from '../../context/AIContext'

/** The photos waiting in the queue, next one first. */
export function NextUpList() {
    const { processingQueue } = useAI()

    return (
        <div className="h-[600px] border rounded border-border bg-surface-0/30 overflow-hidden flex flex-col">
            <div className="bg-surface-2 px-4 py-2 text-xs font-semibold text-text-secondary">
                Next Up
            </div>
            <div className="flex-1 p-0 h-full">
                {processingQueue.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-text-tertiary text-sm italic p-8">
                        Queue is empty
                    </div>
                ) : (
                    <Virtuoso
                        style={{ height: '100%' }}
                        data={processingQueue}
                        itemContent={(index, p) => (
                            <div className="px-2 py-1 text-xs text-text-secondary truncate border-b border-border/50 flex gap-2 hover:bg-surface-2">
                                <span className="text-text-tertiary font-mono w-8 text-right shrink-0">{index + 1}.</span>
                                <span className="truncate">{p.file_path || `Photo #${p.id}`}</span>
                            </div>
                        )}
                    />
                )}
            </div>
        </div>
    )
}
