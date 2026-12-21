import { buttonPrimary } from './buttonStyles'

interface EmptyStateProps {
    icon: React.ReactNode
    title: string
    description: string
    action?: {
        label: string
        onClick: () => void
    }
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
    return (
        <div className="flex flex-col items-center justify-center h-full min-h-[300px] text-center px-8">
            <div className="text-text-tertiary mb-4">{icon}</div>
            <h3 className="text-lg font-semibold text-text-primary mb-2">{title}</h3>
            <p className="text-sm text-text-secondary max-w-md mb-6">{description}</p>
            {action && (
                <button
                    onClick={action.onClick}
                    className={buttonPrimary}
                >
                    {action.label}
                </button>
            )}
        </div>
    )
}
