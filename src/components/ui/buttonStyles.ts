/**
 * Shared class strings for buttons and text fields, built from the colour tokens (src/styles/tokens.css). Hover and pressed fills are the
 * derived utilities in src/index.css. One filled accent button per area: the primary action; danger is tinted text, never a red block.
 */
const base = 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md text-sm font-medium disabled:opacity-50 disabled:pointer-events-none';

export const buttonPrimary = `${base} bg-accent text-accent-contrast hover:bg-accent-hover active:bg-accent-pressed`;
export const buttonSecondary = `${base} bg-surface-2 text-text-primary border border-border-strong hover:bg-surface-3 active:bg-pressed`;
export const buttonGhost = `${base} text-text-primary hover:bg-surface-3 active:bg-pressed`;
export const buttonDanger = `${base} text-danger border border-danger hover:bg-danger-hover active:bg-danger-pressed`;

export const fieldClass = 'w-full bg-surface-1 border border-border-strong rounded px-2 py-1.5 text-text-primary placeholder:text-text-tertiary disabled:opacity-50';
