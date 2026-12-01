/** Writing a file must leave either the old content or the complete new one, never half of it. */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { replaceFile, writeFileAtomicallySync } from '../../../electron/infrastructure/atomicFile';

describe('atomic file writes', () => {
    let dir: string;
    let target: string;
    beforeEach(() => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spo-atomic-'));
        target = path.join(dir, 'config.json');
        fs.writeFileSync(target, 'old');
    });
    afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });

    it('replaces the content and leaves no temporary file', async () => {
        writeFileAtomicallySync(target, 'new');
        expect(fs.readFileSync(target, 'utf8')).toBe('new');

        await replaceFile(target, temporary => fs.promises.writeFile(temporary, 'newer'));

        expect(fs.readFileSync(target, 'utf8')).toBe('newer');
        expect(fs.readdirSync(dir)).toEqual(['config.json']);
    });

    it('keeps the old content when the write stops half way', async () => {
        await expect(replaceFile(target, async temporary => {
            await fs.promises.writeFile(temporary, 'half');
            throw new Error('cut off');
        })).rejects.toThrow('cut off');

        expect(fs.readFileSync(target, 'utf8')).toBe('old');
        expect(fs.readdirSync(dir)).toEqual(['config.json']);
    });

    it('writes into a new file under a temporary name first', async () => {
        const preview = path.join(dir, 'preview.jpg');

        await replaceFile(preview, async temporary => {
            await fs.promises.writeFile(temporary, 'image');
            expect(fs.existsSync(preview)).toBe(false);
        });

        expect(fs.readFileSync(preview, 'utf8')).toBe('image');
    });
});
