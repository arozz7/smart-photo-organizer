import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { buttonPrimary, buttonSecondary, buttonGhost, buttonDanger, fieldClass } from '../../../../src/components/ui/buttonStyles';

const index = fs.readFileSync(path.resolve(__dirname, '../../../../src/index.css'), 'utf8');
const styles = { buttonPrimary, buttonSecondary, buttonGhost, buttonDanger, fieldClass };

describe('shared button and field styles', () => {
    it.each(Object.entries(styles))('%s uses colour tokens only', (_name, classes) => {
        expect(classes).not.toMatch(/-(gray|slate|indigo|red|green|blue|yellow|amber|white|black)\b/);
    });

    it('gives every button a visible disabled state that does not rely on colour alone', () => {
        for (const classes of [buttonPrimary, buttonSecondary, buttonGhost, buttonDanger]) expect(classes).toContain('disabled:opacity-50');
    });

    it('puts the accent only on the primary action', () => {
        expect(buttonPrimary).toContain('bg-accent');
        for (const classes of [buttonSecondary, buttonGhost, buttonDanger]) expect(classes).not.toMatch(/(?<![-\w:])bg-accent(?![-\w])/);
    });

    it('uses only derived hover and pressed utilities that exist in index.css', () => {
        const used = new Set(Object.values(styles).join(' ').match(/(?:hover|active):(bg-(?:accent-hover|accent-pressed|pressed|danger-hover|danger-pressed))/g)?.map(match => match.split(':')[1]));
        expect(used.size).toBeGreaterThan(0);
        for (const name of used) expect(index, name).toContain(`@utility ${name} {`);
    });

    it('draws the danger button as tinted text, not a filled red block', () => {
        expect(buttonDanger).toContain('text-danger');
        expect(buttonDanger).not.toMatch(/(?<![-\w:])bg-danger(?![-\w])/);
    });
});
