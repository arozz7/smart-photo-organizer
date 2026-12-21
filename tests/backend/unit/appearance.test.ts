import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { parseAppearance, resolveTheme, firstPaintColor, nativeThemeSource, APPEARANCE_CHOICES } from '../../../electron/core/services/appearance';

const css = fs.readFileSync(path.resolve(__dirname, '../../../src/styles/tokens.css'), 'utf8');
const surface0 = (theme: string) => css.match(new RegExp(String.raw`\[data-theme="${theme}"\]\s*[{][^}]*--surface-0:\s*(#[0-9a-f]{6})`, 'i'))![1].toLowerCase();

describe('parseAppearance', () => {
    it.each(APPEARANCE_CHOICES)('keeps the choice %s', choice => {
        expect(parseAppearance(choice)).toBe(choice);
    });

    it.each([undefined, null, 42, 'dark', '', {}])('falls back to graphite for %j', value => {
        expect(parseAppearance(value)).toBe('graphite');
    });
});

describe('resolveTheme', () => {
    it('uses the chosen theme', () => {
        expect(resolveTheme('graphite', false)).toBe('graphite');
        expect(resolveTheme('sand', true)).toBe('sand');
    });

    it('follows the system when asked to', () => {
        expect(resolveTheme('system', true)).toBe('graphite');
        expect(resolveTheme('system', false)).toBe('sand');
    });
});

describe('firstPaintColor', () => {
    it('is the surface-0 colour of the theme in effect, so the window opens in the right colour', () => {
        expect(firstPaintColor('graphite', false)).toBe(surface0('graphite'));
        expect(firstPaintColor('sand', true)).toBe(surface0('sand'));
        expect(firstPaintColor('system', true)).toBe(surface0('graphite'));
        expect(firstPaintColor('system', false)).toBe(surface0('sand'));
    });
});

describe('nativeThemeSource', () => {
    it('tells the system dark for Graphite, light for Sand, and to decide for system', () => {
        expect(nativeThemeSource('graphite')).toBe('dark');
        expect(nativeThemeSource('sand')).toBe('light');
        expect(nativeThemeSource('system')).toBe('system');
    });
});
