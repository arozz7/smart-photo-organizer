import SettingsSection from './SettingsSection'
import { useAppearance } from '../../context/AppearanceContext'
import type { Appearance } from '../../../electron/core/services/appearance'

const CHOICES: { value: Appearance; label: string; hint: string }[] = [
    { value: 'graphite', label: 'Graphite', hint: 'Dark, easy on the eyes in a dim room' },
    { value: 'sand', label: 'Sand', hint: 'Light and warm, for a bright room' },
    { value: 'system', label: 'Follow the system', hint: 'Dark or light, as Windows is set' },
]

/** Settings > Appearance: the look of the whole app, saved at once. */
export default function AppearanceSection() {
    const { appearance, setAppearance } = useAppearance()

    return (
        <SettingsSection title="Appearance">
            <fieldset className="space-y-2">
                <legend className="sr-only">Colour theme</legend>
                {CHOICES.map(choice => (
                    <label key={choice.value} className="flex items-start gap-3 p-3 rounded-lg border border-border bg-surface-1 cursor-pointer has-[:checked]:bg-accent-subtle has-[:checked]:border-accent">
                        <input
                            type="radio"
                            name="appearance"
                            value={choice.value}
                            checked={appearance === choice.value}
                            onChange={() => void setAppearance(choice.value)}
                            className="mt-1 accent-accent"
                        />
                        <span>
                            <span className="block text-sm font-medium text-text-primary">{choice.label}</span>
                            <span className="block text-xs text-text-secondary">{choice.hint}</span>
                        </span>
                    </label>
                ))}
            </fieldset>
        </SettingsSection>
    )
}
