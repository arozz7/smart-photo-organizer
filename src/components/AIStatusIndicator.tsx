import React from 'react';
import { useAI } from '../context/AIContext';
import { LightningBoltIcon, DesktopIcon, ExclamationTriangleIcon, UpdateIcon } from '@radix-ui/react-icons';
import * as Tooltip from '@radix-ui/react-tooltip';

export const AIStatusIndicator: React.FC = () => {
    const { aiMode, vlmEnabled } = useAI();

    // Loading State
    if (aiMode === 'UNKNOWN') {
        return (
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium select-none text-text-secondary bg-surface-2 border-border">
                <UpdateIcon className="w-3.5 h-3.5 animate-spin" />
                <span>Starting AI...</span>
            </div>
        );
    }

    let icon;
    let label;
    let colorClass;
    let tooltip;

    switch (aiMode) {
        case 'GPU':
            icon = <LightningBoltIcon className="w-3.5 h-3.5" />;
            label = "Enhanced (GPU)";
            colorClass = "text-success bg-success/10 border-success/30";
            tooltip = "AI requires NVIDIA GPU. Maximum speed and features enabled.";
            break;
        case 'CPU':
            icon = <DesktopIcon className="w-3.5 h-3.5" />;
            label = "Enhanced (CPU)";
            colorClass = "text-info bg-info/10 border-info/30";
            tooltip = "Running on CPU. Slower performance but full feature set.";
            break;
        case 'SAFE_MODE':
            icon = <ExclamationTriangleIcon className="w-3.5 h-3.5" />;
            label = "Safe Mode";
            colorClass = "text-warning bg-warning/10 border-warning/30";
            tooltip = "Restricted Mode. Advanced features disabled due to compatibility issues.";
            break;
        default:
            return null;
    }

    return (
        <div className="flex flex-col gap-1">
            <Tooltip.Provider>
                <Tooltip.Root delayDuration={200}>
                    <Tooltip.Trigger asChild>
                        <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium select-none cursor-help ${colorClass}`}>
                            {icon}
                            <span>{label}</span>
                        </div>
                    </Tooltip.Trigger>
                    <Tooltip.Portal>
                        <Tooltip.Content className="z-tooltip px-3 py-1.5 text-xs bg-surface-2 text-text-primary rounded border border-border shadow-xl" sideOffset={5}>
                            {tooltip}
                            <Tooltip.Arrow className="fill-border" />
                        </Tooltip.Content>
                    </Tooltip.Portal>
                </Tooltip.Root>
            </Tooltip.Provider>

            {vlmEnabled === false && (
                <div className="px-2 text-[11px] text-text-tertiary text-center">
                    Tagging Unavailable
                </div>
            )}
        </div>
    );
};
