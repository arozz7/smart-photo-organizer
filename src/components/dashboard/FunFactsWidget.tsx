import { ReloadIcon } from '@radix-ui/react-icons'

interface FunFact {
    text: string;
    type: string;
}

interface FunFactsWidgetProps {
    fact: FunFact | null;
    onRefresh: () => void;
}

export default function FunFactsWidget({ fact, onRefresh }: FunFactsWidgetProps) {
    return (
        <div className="bg-surface-1 rounded-lg border border-border p-6">
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-text-primary">Fun Fact</h3>
                <button
                    onClick={onRefresh}
                    className="p-1.5 rounded-md text-text-secondary hover:text-text-primary hover:bg-surface-3 transition-colors"
                    title="Show another fact"
                >
                    <ReloadIcon className="w-4 h-4" />
                </button>
            </div>

            <div className="flex items-center gap-3 min-h-[48px]">
                <span className="text-2xl flex-shrink-0">💡</span>
                <p className="text-sm text-text-secondary leading-relaxed">
                    {fact?.text || 'Loading...'}
                </p>
            </div>
        </div>
    );
}
