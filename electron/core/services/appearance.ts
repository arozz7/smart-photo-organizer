/** The look of the app: Graphite (dark), Sand (light), or whichever the operating system uses. */
export const APPEARANCE_CHOICES = ['graphite', 'sand', 'system'] as const;
export type Appearance = (typeof APPEARANCE_CHOICES)[number];
export type Theme = 'graphite' | 'sand';

/** surface-0 of each theme (src/styles/tokens.css; a test keeps them equal): the window is painted this colour before the page loads. */
const FIRST_PAINT: Record<Theme, string> = { graphite: '#121212', sand: '#f5f0e7' };

/** Anything that is not a known choice becomes Graphite, the default. */
export function parseAppearance(value: unknown): Appearance {
    return APPEARANCE_CHOICES.find(choice => choice === value) ?? 'graphite';
}

export function resolveTheme(appearance: Appearance, systemIsDark: boolean): Theme {
    if (appearance === 'system') return systemIsDark ? 'graphite' : 'sand';
    return appearance;
}

export function firstPaintColor(appearance: Appearance, systemIsDark: boolean): string {
    return FIRST_PAINT[resolveTheme(appearance, systemIsDark)];
}

/** What the operating system should be told, so the window frame, menus and `prefers-color-scheme` agree with the choice. */
export function nativeThemeSource(appearance: Appearance): 'dark' | 'light' | 'system' {
    if (appearance === 'system') return 'system';
    return appearance === 'graphite' ? 'dark' : 'light';
}
