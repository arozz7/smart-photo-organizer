import React from 'react';

interface FloatingActionBarProps {
    selectedCount: number;
    onClearSelection: () => void;
    children: React.ReactNode;
}

export function FloatingActionBar({ selectedCount, onClearSelection, children }: FloatingActionBarProps) {
    if (selectedCount === 0) return null;

    return (
        <div className="fixed bottom-10 left-1/2 -translate-x-1/2 bg-surface-0/95 border border-border shadow-2xl rounded-full px-6 py-3 flex items-center gap-4 z-sticky animate-in slide-in-from-bottom-4 fade-in duration-200 backdrop-blur-md">
            <div className="text-sm font-medium text-text-primary border-r border-border pr-4 whitespace-nowrap">
                {selectedCount} selected
            </div>

            <div className="flex items-center gap-4">
                {children}
            </div>

            <div className="border-l border-border pl-4">
                <button
                    onClick={onClearSelection}
                    className="text-xs text-text-secondary hover:text-text-primary transition-colors whitespace-nowrap"
                >
                    Cancel
                </button>
            </div>
        </div>
    );
}

interface ActionButtonProps {
    onClick: () => void;
    label: string;
    icon?: React.ReactNode;
    disabled?: boolean;
    variant?: 'default' | 'primary' | 'danger' | 'success';
    loading?: boolean;
}

export function FloatingActionButton({
    onClick,
    label,
    icon,
    disabled,
    variant = 'default',
    loading
}: ActionButtonProps) {
    const variants = {
        default: 'text-accent',
        primary: 'text-accent',
        danger: 'text-danger',
        success: 'text-success'
    };

    return (
        <button
            onClick={onClick}
            disabled={disabled || loading}
            className={`text-sm font-medium transition-colors flex items-center gap-2 disabled:opacity-50 ${variants[variant]}`}
        >
            {loading ? (
                <div className={`animate-spin h-4 w-4 border-2 border-current border-t-transparent rounded-full`} />
            ) : icon}
            {label}
        </button>
    );
}
