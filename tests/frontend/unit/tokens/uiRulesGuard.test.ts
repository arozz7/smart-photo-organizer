import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** The shared interface rules that a file can break by one class: checked on every source file under src/. */
const root = path.resolve(__dirname, '../../../..');
const sources = execFileSync('git', ['ls-files', 'src'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter(file => /\.(tsx|ts)$/.test(file));
const index = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8');

function filesMatching(pattern: RegExp): string[] {
    return sources.filter(file => pattern.test(fs.readFileSync(path.join(root, file), 'utf8')));
}

describe('interface rules', () => {
    it('uses no text size below the 11 px floor', () => {
        expect(filesMatching(/text-\[(?:[0-9]|10)(?:\.\d+)?px\]/)).toEqual([]);
    });

    it('moves only what changes: no transition-all', () => {
        expect(filesMatching(/transition-all/)).toEqual([]);
    });

    it('turns off non-essential motion when the system asks for reduced motion, but keeps spinners turning', () => {
        const block = index.match(/@media \(prefers-reduced-motion: reduce\)\s*[{]([\s\S]*?)\n[}]/)?.[1] ?? '';
        expect(block).toContain('animation-duration');
        expect(block).toContain('transition-duration');
        expect(block).toContain(':not(.animate-spin)');
    });

    it('keeps the keyboard focus ring even where a class removes the outline', () => {
        const rule = index.match(/\*:focus-visible[^{]*[{]([^}]*)[}]/)?.[1] ?? '';
        expect(rule).toMatch(/outline:\s*2px solid var\(--accent\)\s*!important/);
        expect(index).not.toMatch(/@layer base\s*[{]\s*\*:focus-visible/);
    });
    it('never puts a status colour as text on a strong fill of the same colour (red on red)', () => {
        const strong = String.raw`(?:/(?:[3-9]\d|100))?(?![\w/-])`;
        const clash = new RegExp(String.raw`bg-(danger|warning|success|info)${strong}[^\n]*\btext-\1\b|\btext-(danger|warning|success|info)\b[^\n]*bg-\2${strong}`);
        expect(filesMatching(clash)).toEqual([]);
    });

    it('draws a selection or hover layer over a photo translucent, never as an opaque fill that hides it', () => {
        expect(filesMatching(/absolute inset-0 bg-(?:accent-subtle|accent|surface-[0-3])(?![\w/-])/)).toEqual([]);
    });

    it('uses lucide for icons, not the old Radix icon set', () => {
        expect(filesMatching(/@radix-ui\/react-icons/)).toEqual([]);
        expect(index).toMatch(/svg\.lucide:not\(\[class\*="w-"\]\)/);
    });
});
