import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(path, 'utf-8');
const tokens = read('src/styles/tokens.css');
const splash = read('public/splash.html');

/** The value of `--name` inside the block that starts with `selector`. */
const value = (css: string, selector: string, name: string) => {
    const block = css.slice(css.indexOf(selector));
    return new RegExp(`${name}: *([^;]+);`).exec(block)?.[1];
};

describe('splash screen colours', () => {
    it.each([['graphite', ':root,\n[data-theme="graphite"]', ':root {'], ['sand', '[data-theme="sand"]', '[data-theme="sand"] {']])('match the %s theme of the app', (_theme, tokenSelector, splashSelector) => {
        for (const name of ['--surface-0', '--text-primary', '--text-tertiary', '--border', '--accent']) {
            expect(value(splash, splashSelector, name), name).toBe(value(tokens, tokenSelector, name));
        }
    });

    it('takes no colour from the old palette', () => {
        expect(splash).not.toMatch(/#111827|#3b82f6|#9ca3af|#e5e7eb/i);
    });
});
