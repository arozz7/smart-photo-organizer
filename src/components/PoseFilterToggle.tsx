import { PoseFilterMode } from '../hooks/usePoseFilter';

interface PoseFilterToggleProps {
    mode: PoseFilterMode;
    onModeChange: (mode: PoseFilterMode) => void;
}

const OPTIONS: { value: PoseFilterMode; label: string }[] = [
    { value: 'all',     label: 'All Poses' },
    { value: 'frontal', label: 'Frontal (≤30°)' },
    { value: 'profile', label: 'Profile (>45°)' },
];

export function PoseFilterToggle({ mode, onModeChange }: PoseFilterToggleProps) {
    return (
        <div className="flex items-center gap-1.5">
            <span className="text-xs text-text-tertiary whitespace-nowrap">Pose:</span>
            <div className="flex rounded-md border border-border overflow-hidden text-xs">
                {OPTIONS.map(opt => (
                    <button
                        key={opt.value}
                        onClick={() => onModeChange(opt.value)}
                        className={`px-2 py-1 transition-colors whitespace-nowrap ${
                            mode === opt.value
                                ? 'bg-accent text-accent-contrast'
                                : 'bg-surface-1 text-text-secondary hover:text-text-primary hover:bg-surface-3'
                        }`}
                        title={opt.label}
                    >
                        {opt.label}
                    </button>
                ))}
            </div>
        </div>
    );
}
