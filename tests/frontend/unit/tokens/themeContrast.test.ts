import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * The shared contrast rules for the app's two themes (studio guidelines v0.3, themes section 4), run on the values in
 * src/styles/tokens.css. Thresholds: 4.5:1 for text, 3:1 for a control outline or graphic. Derived states are the shared mixing rules.
 */
type Rgb = [number, number, number];
const css = fs.readFileSync(path.resolve(__dirname, '../../../../src/styles/tokens.css'), 'utf8');

function themeTokens(theme: string): Record<string, string> {
    const block = css.match(new RegExp(`\\[data-theme="${theme}"\\]\\s*\\{([^}]*)\\}`));
    if (!block) throw new Error(`no ${theme} block in tokens.css`);
    return Object.fromEntries([...block[1].matchAll(/--([\w-]+):\s*([^;]+);/g)].map(match => [match[1], match[2].trim()]));
}

const rgb = (hex: string): Rgb => {
    expect(hex, `${hex} is a 6-digit hex colour`).toMatch(/^#[0-9a-f]{6}$/i);
    return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
};
const mix = (from: Rgb, to: Rgb, share: number): Rgb => from.map((value, i) => value * (1 - share) + to[i] * share) as Rgb;
const distance = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const luminance = ([r, g, b]: Rgb) => {
    const [lr, lg, lb] = [r, g, b].map(channel => {
        const value = channel / 255;
        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
};
const contrast = (a: Rgb, b: Rgb) => {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
};

const SURFACES = ['surface-0', 'surface-1', 'surface-2'];
const STATUSES = ['success', 'warning', 'danger', 'info'];

describe.each(['graphite', 'sand'])('%s theme', theme => {
    const tokens = themeTokens(theme);
    const color = (name: string): Rgb => rgb(tokens[name]);
    const ratio = (foreground: string, background: string) => contrast(color(foreground), color(background));

    it('defines every token of the shared vocabulary', () => {
        for (const name of ['surface-0', 'surface-1', 'surface-2', 'surface-3', 'border', 'border-strong', 'text-primary', 'text-secondary', 'text-tertiary',
            'accent', 'accent-contrast', 'accent-subtle', ...STATUSES, 'scrim', 'stage', 'chart-1', 'chart-2', 'chart-3']) {
            expect(tokens[name], name).toBeTruthy();
        }
    });

    it.each(SURFACES)('keeps text-primary, text-secondary and text-tertiary readable (4.5:1) on %s', surface => {
        for (const text of ['text-primary', 'text-secondary', 'text-tertiary']) expect(ratio(text, surface), `${text} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    });

    it('keeps text-primary and text-secondary readable on surface-3', () => {
        expect(ratio('text-primary', 'surface-3')).toBeGreaterThanOrEqual(4.5);
        expect(ratio('text-secondary', 'surface-3')).toBeGreaterThanOrEqual(4.5);
    });

    it.each(SURFACES)('keeps the accent readable as text (4.5:1) and as a focus ring (3:1) on %s', surface => {
        expect(ratio('accent', surface)).toBeGreaterThanOrEqual(4.5);
        expect(ratio('accent', surface)).toBeGreaterThanOrEqual(3);
    });

    it('keeps the text on a filled accent button readable at rest, hovered and pressed', () => {
        const accent = color('accent');
        const text = color('accent-contrast');
        const toward = color('text-primary');
        expect(contrast(text, accent)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(text, mix(accent, toward, 0.12))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(text, mix(accent, toward, 0.24))).toBeGreaterThanOrEqual(4.5);
    });

    it.each(SURFACES)('keeps status colours readable as text on %s', surface => {
        for (const status of STATUSES) expect(ratio(status, surface), `${status} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    });

    it('keeps danger text readable on its hover and pressed tints', () => {
        const panel = color('surface-1');
        for (const share of [0.06, 0.1]) expect(contrast(color('danger'), mix(panel, color('danger'), share))).toBeGreaterThanOrEqual(4.5);
    });

    it.each(['surface-0', 'surface-1'])('keeps every status colour readable as text on its own 10 percent tint (rest) and 15 percent tint (hover) over %s', surface => {
        // Not over surface-2: on Sand its beige leaves no room for a visible tint that stays readable, so raised cards use a border and text only.
        for (const status of STATUSES) {
            for (const share of [0.1, 0.15]) expect(contrast(color(status), mix(color(surface), color(status), share)), `${status} at ${share} on ${surface}`).toBeGreaterThanOrEqual(4.5);
        }
    });

    it.each(SURFACES)('keeps control outlines (border-strong) visible, 3:1, on %s', surface => {
        expect(ratio('border-strong', surface)).toBeGreaterThanOrEqual(3);
    });

    it('keeps the stage neutral grey with readable text, and every surface step different from the next', () => {
        const [r, g, b] = color('stage');
        expect(r === g && g === b).toBe(true);
        expect(ratio('text-primary', 'stage')).toBeGreaterThanOrEqual(4.5);
        const steps = ['surface-0', 'surface-1', 'surface-2', 'surface-3'];
        for (let i = 0; i < steps.length - 1; i++) expect(tokens[steps[i]]).not.toBe(tokens[steps[i + 1]]);
    });

    it('keeps text readable on the selection tint, which is the accent at 14 percent over the panel', () => {
        expect(ratio('text-primary', 'accent-subtle')).toBeGreaterThanOrEqual(4.5);
        expect(ratio('text-secondary', 'accent-subtle')).toBeGreaterThanOrEqual(4.5);
        const expected = mix(color('surface-1'), color('accent'), 0.14);
        expect(distance(color('accent-subtle'), expected)).toBeLessThanOrEqual(3);
    });

    it('keeps the accent at least 40 apart from every status colour, so the accent is never read as a status', () => {
        for (const status of STATUSES) expect(distance(color('accent'), color(status)), status).toBeGreaterThanOrEqual(40);
    });

    it('keeps text readable on hovered rows, menu items and hovered selected rows, with selected clearly stronger than hover', () => {
        const primary = color('text-primary');
        const hoverRow = mix(color('surface-1'), primary, 0.05);
        const hoverMenuItem = mix(color('surface-2'), primary, 0.05);
        const hoverSelected = mix(color('accent-subtle'), primary, 0.06);
        for (const background of [hoverRow, hoverMenuItem, hoverSelected]) {
            expect(contrast(primary, background)).toBeGreaterThanOrEqual(4.5);
            expect(contrast(color('text-secondary'), background)).toBeGreaterThanOrEqual(4.5);
        }
        const hoverStep = distance(hoverRow, color('surface-1'));
        expect(distance(color('accent-subtle'), color('surface-1'))).toBeGreaterThanOrEqual(1.5 * hoverStep);
    });

    it('keeps the secondary and ghost hover and pressed fills readable', () => {
        for (const share of [0.08, 0.16]) {
            expect(contrast(color('text-primary'), mix(color('surface-3'), color('text-primary'), share))).toBeGreaterThanOrEqual(4.5);
        }
    });

    it('gives the three chart colours 3:1 against every surface and 40 or more between each pair', () => {
        const charts = ['chart-1', 'chart-2', 'chart-3'];
        for (const chart of charts) for (const surface of SURFACES) expect(ratio(chart, surface), `${chart} on ${surface}`).toBeGreaterThanOrEqual(3);
        for (let i = 0; i < charts.length; i++) for (let j = i + 1; j < charts.length; j++) {
            expect(distance(color(charts[i]), color(charts[j])), `${charts[i]} and ${charts[j]}`).toBeGreaterThanOrEqual(40);
        }
    });
});

describe('the brand accent pair', () => {
    it('uses the brand sage on Graphite and the darker sage on Sand', () => {
        expect(themeTokens('graphite').accent.toLowerCase()).toBe('#89977d');
        expect(themeTokens('graphite')['accent-contrast'].toLowerCase()).toBe('#0a0a0a');
        expect(themeTokens('sand').accent.toLowerCase()).toBe('#555e4e');
        expect(themeTokens('sand')['accent-contrast'].toLowerCase()).toBe('#ffffff');
    });
});

describe('the Tailwind mapping', () => {
    const index = fs.readFileSync(path.resolve(__dirname, '../../../../src/index.css'), 'utf8');

    it('imports the tokens and maps each colour token to a utility name', () => {
        expect(index).toMatch(/@import\s+["']\.\/styles\/tokens\.css["']/);
        for (const name of ['surface-0', 'surface-1', 'surface-2', 'surface-3', 'border', 'border-strong', 'text-primary', 'text-secondary', 'text-tertiary',
            'accent', 'accent-contrast', 'accent-subtle', 'success', 'warning', 'danger', 'info', 'scrim', 'stage', 'chart-1', 'chart-2', 'chart-3']) {
            expect(index, name).toContain(`--color-${name}: var(--${name});`);
        }
    });
});

describe('derived states and focus in index.css', () => {
    const index = fs.readFileSync(path.resolve(__dirname, '../../../../src/index.css'), 'utf8');
    const utility = (name: string) => index.match(new RegExp(`@utility ${name} [{]([^}]*)[}]`))?.[1] ?? '';

    it.each([
        ['bg-accent-hover', 'var(--accent), var(--text-primary) 12%'],
        ['bg-accent-pressed', 'var(--accent), var(--text-primary) 24%'],
        ['bg-pressed', 'var(--surface-3), var(--text-primary) 8%'],
        ['bg-danger-hover', 'var(--surface-1), var(--danger) 6%'],
        ['bg-danger-pressed', 'var(--surface-1), var(--danger) 10%'],
    ])('defines %s with the mixing share the contrast tests check', (name, mixed) => {
        expect(utility(name)).toContain(`color-mix(in srgb, ${mixed})`);
    });

    it('draws the keyboard focus ring in the accent', () => {
        expect(index).toMatch(/\*:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--accent\)/);
    });
});
