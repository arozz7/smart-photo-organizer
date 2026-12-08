import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const require = createRequire(import.meta.url);
const { ICON_SIZES, renderIcon, buildIco, makeIcons } = require('../../../../scripts/branding/make-icons.cjs');

const root = path.resolve(__dirname, '../../../..');
const svgDir = path.join(root, 'docs/branding/icons');

/** The entries of an .ico file: [width, height, offset, length], with 256 stored as 0 in the file. */
function icoEntries(file: Buffer): { width: number; height: number; offset: number; length: number }[] {
    expect(file.readUInt16LE(0)).toBe(0); // reserved
    expect(file.readUInt16LE(2)).toBe(1); // type: icon
    const count = file.readUInt16LE(4);
    return Array.from({ length: count }, (_, i) => {
        const at = 6 + i * 16;
        return { width: file[at] || 256, height: file[at + 1] || 256, length: file.readUInt32LE(at + 8), offset: file.readUInt32LE(at + 12) };
    });
}

describe('branding icons', () => {
    it('renders the icon at the exact size asked for', async () => {
        for (const size of [16, 48, 256]) {
            const meta = await sharp(await renderIcon(svgDir, size)).metadata();
            expect([meta.format, meta.width, meta.height]).toEqual(['png', size, size]);
        }
    });

    it('uses the small artwork (the aperture alone) at 32 px and below, and the full camera above', async () => {
        const small = await sharp(await renderIcon(svgDir, 32)).raw().toBuffer();
        const fromFull = await sharp(path.join(svgDir, 'spo-app-icon-light.svg'), { density: 384 }).resize(32, 32).raw().toBuffer();
        expect(small.equals(fromFull)).toBe(false);

        const big = await sharp(await renderIcon(svgDir, 64)).raw().toBuffer();
        const bigFromSmall = await sharp(path.join(svgDir, 'spo-app-icon-small.svg'), { density: 384 }).resize(64, 64).raw().toBuffer();
        expect(big.equals(bigFromSmall)).toBe(false);
    });

    it('packs every size into one .ico whose entries are real PNGs of the stated size', async () => {
        const ico: Buffer = await buildIco(svgDir, ICON_SIZES);
        const entries = icoEntries(ico);

        expect(entries.map(entry => entry.width)).toEqual(ICON_SIZES);
        for (const entry of entries) {
            const meta = await sharp(ico.subarray(entry.offset, entry.offset + entry.length)).metadata();
            expect([meta.format, meta.width, meta.height]).toEqual(['png', entry.width, entry.height]);
        }
    });

    describe('makeIcons', () => {
        let out: string;
        beforeAll(async () => {
            out = fs.mkdtempSync(path.join(os.tmpdir(), 'spo-icons-'));
            await makeIcons({ svgDir, buildDir: path.join(out, 'build'), publicDir: path.join(out, 'public') });
        });
        afterAll(() => fs.rmSync(out, { recursive: true, force: true }));

        it('writes the installer icon, the .ico and the window icon', async () => {
            expect((await sharp(path.join(out, 'build/icon-1024.png')).metadata()).width).toBe(1024);
            expect(icoEntries(fs.readFileSync(path.join(out, 'build/icon.ico'))).length).toBe(ICON_SIZES.length);
            expect((await sharp(path.join(out, 'public/icon.png')).metadata()).width).toBe(512);
        });
    });

    it('has the generated files committed, made by the script from the current artwork', async () => {
        const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'spo-icons-'));
        try {
            await makeIcons({ svgDir, buildDir: path.join(temp, 'build'), publicDir: path.join(temp, 'public') });
            for (const file of ['build/icon-1024.png', 'build/icon.ico', 'public/icon.png']) {
                const made = await sharp(path.join(temp, file)).raw().toBuffer().catch(() => null);
                const committed = await sharp(path.join(root, file)).raw().toBuffer().catch(() => null);
                if (file.endsWith('.ico')) {
                    expect(fs.readFileSync(path.join(root, file)).equals(fs.readFileSync(path.join(temp, file)))).toBe(true);
                } else {
                    expect(committed && made && committed.equals(made)).toBe(true);
                }
            }
        } finally {
            fs.rmSync(temp, { recursive: true, force: true });
        }
    });
});
