interface SettingsToggleProps {
    label: string
    description: string
    value: boolean
    onChange: (val: boolean) => void
}

export default function SettingsToggle({ label, description, value, onChange }: SettingsToggleProps) {
    return (
        <div className="flex items-center justify-between">
            <div>
                <h4 className="font-medium text-text-primary">{label}</h4>
                <p className="text-sm text-text-secondary max-w-sm">{description}</p>
            </div>
            <button
                onClick={() => onChange(!value)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-border ${value ? 'bg-accent' : 'bg-surface-2'}`}
            >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-text-primary transition-transform ${value ? 'translate-x-6' : 'translate-x-1'}`} />
            </button>
        </div>
    );
}
