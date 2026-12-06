import React, { useState, useRef, useEffect, useCallback } from 'react';
import { buttonSecondary } from './buttonStyles';

export interface ActionDropdownItem {
    label: string;
    icon?: React.ReactNode;
    onClick: () => void;
    disabled?: boolean;
    variant?: 'default' | 'primary' | 'danger';
    loading?: boolean;
}

interface ActionDropdownProps {
    label: string;
    items: ActionDropdownItem[];
    className?: string;
    testId?: string;
}

/**
 * A reusable dropdown menu for grouping secondary actions.
 * Used to declutter headers with many action buttons.
 */
export const ActionDropdown: React.FC<ActionDropdownProps> = ({
    label,
    items,
    className = '',
    testId = 'action-dropdown'
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);

    // Close on outside click
    useEffect(() => {
        if (!isOpen) return;

        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen]);

    // Close on ESC key
    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsOpen(false);
                buttonRef.current?.focus();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isOpen]);

    const handleItemClick = useCallback((item: ActionDropdownItem) => {
        if (item.disabled || item.loading) return;
        item.onClick();
        setIsOpen(false);
    }, []);

    const variantStyles = {
        default: 'text-text-primary hover:bg-surface-3',
        primary: 'text-accent hover:bg-accent-subtle',
        danger: 'text-danger hover:bg-danger-hover',
    };

    return (
        <div ref={dropdownRef} className={`relative ${className}`} data-testid={testId}>
            {/* Trigger Button */}
            <button
                ref={buttonRef}
                onClick={() => setIsOpen(!isOpen)}
                className={buttonSecondary}
                data-testid={`${testId}-trigger`}
                aria-expanded={isOpen}
                aria-haspopup="true"
            >
                {label}
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
            </button>

            {/* Dropdown Menu */}
            {isOpen && (
                <div
                    className="absolute top-full right-0 mt-1 w-64 bg-surface-2 border border-border rounded-lg shadow-xl z-overlay overflow-hidden animate-in fade-in slide-in-from-top-1 duration-150"
                    role="menu"
                    data-testid={`${testId}-menu`}
                >
                    {items.map((item, index) => (
                        <button
                            key={index}
                            onClick={() => handleItemClick(item)}
                            disabled={item.disabled || item.loading}
                            className={`
                                w-full text-left px-4 py-2.5 text-sm flex items-center gap-3
                                ${variantStyles[item.variant || 'default']}
                                ${item.disabled || item.loading ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
                            `}
                            role="menuitem"
                            data-testid={`${testId}-item-${index}`}
                        >
                            {item.loading ? (
                                <div className="h-4 w-4 animate-spin border-2 border-current border-t-transparent rounded-full" />
                            ) : item.icon ? (
                                <span className="h-4 w-4 flex-shrink-0">{item.icon}</span>
                            ) : null}
                            <span className="flex-1">{item.label}</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

export default ActionDropdown;
