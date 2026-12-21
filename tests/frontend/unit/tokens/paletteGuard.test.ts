import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const root = path.resolve(__dirname, '../../../..');
const { scan } = require('../../../../scripts/dev/palette-scan.cjs');

interface Counts { palette: number; whiteBlack: number; raw: number }
const baseline = JSON.parse(fs.readFileSync(path.join(root, 'scripts/dev/palette-baseline.json'), 'utf8')) as {
    allowedRaw: string[];
    files: Record<string, Counts>;
};
const current = scan(root) as Record<string, Counts>;

/**
 * The retrofit moves every colour to a token (docs/plans/ui-retrofit-plan.md). This guard only lets the counts go down:
 * a file may not gain a palette class (bg-gray-800), a white/black class (text-white) or a raw colour value, and a file
 * not in the baseline may have none. After lowering counts, record them with `npm run tokens:baseline`.
 * Raw colours are allowed where they are drawn on photographs (they must show on any picture and not follow the theme): see allowedRaw.
 */
describe('colour tokens guard', () => {
    it('lists the files where raw colours are allowed, and each exists', () => {
        expect(baseline.allowedRaw.length).toBeGreaterThan(0);
        for (const file of baseline.allowedRaw) expect(fs.existsSync(path.join(root, file)), file).toBe(true);
    });

    it('lets no file gain palette classes', () => {
        const gained = Object.entries(current).filter(([file, counts]) => counts.palette > (baseline.files[file]?.palette ?? 0)).map(([file]) => file);
        expect(gained).toEqual([]);
    });

    it('lets no file gain white or black classes', () => {
        const gained = Object.entries(current).filter(([file, counts]) => counts.whiteBlack > (baseline.files[file]?.whiteBlack ?? 0)).map(([file]) => file);
        expect(gained).toEqual([]);
    });

    it('lets no file gain raw colour values, except where they are drawn on photographs', () => {
        const gained = Object.entries(current)
            .filter(([file, counts]) => !baseline.allowedRaw.includes(file) && counts.raw > (baseline.files[file]?.raw ?? 0))
            .map(([file]) => file);
        expect(gained).toEqual([]);
    });

    it('has a baseline that names only files that still exist, so a deleted file leaves it', () => {
        for (const file of Object.keys(baseline.files)) expect(fs.existsSync(path.join(root, file)), file).toBe(true);
    });
});
