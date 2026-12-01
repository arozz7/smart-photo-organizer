import { Virtuoso } from 'react-virtuoso'
import { useAI } from '../../context/AIContext'

/** The photos waiting in the queue, next one first. */
export function NextUpList() {
    const { processingQueue } = useAI()

    return (
        <div className="h-[600px] border rounded border-gray-700 bg-gray-900/30 overflow-hidden flex flex-col">
            <div className="bg-gray-700 px-4 py-2 text-xs font-semibold text-gray-300">
                Next Up
            </div>
            <div className="flex-1 p-0 h-full">
                {processingQueue.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-gray-600 text-sm italic p-8">
                        Queue is empty
                    </div>
                ) : (
                    <Virtuoso
                        style={{ height: '100%' }}
                        data={processingQueue}
                        itemContent={(index, p) => (
                            <div className="px-2 py-1 text-xs text-gray-400 truncate border-b border-gray-800/50 flex gap-2 hover:bg-white/5">
                                <span className="text-gray-600 font-mono w-8 text-right shrink-0">{index + 1}.</span>
                                <span className="truncate">{p.file_path || `Photo #${p.id}`}</span>
                            </div>
                        )}
                    />
                )}
            </div>
        </div>
    )
}
