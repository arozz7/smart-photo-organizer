import { describe, it, expect, afterEach } from 'vitest';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { findPrivateValues, checkRepository } = require('../../../scripts/dev/check-privacy.cjs');

// The made-up values are put together here, so that this file does not fail the check itself.
const join = (...parts: string[]) => parts.join('');
const rulesIn = (text: string) => findPrivateValues(text).map((found: { rule: string }) => found.rule);

describe('findPrivateValues', () => {
    it.each([
        ['GitHub token', join('ghp', '_', 'a1B2'.repeat(9))],
        ['API key', join('sk', '-ant-', 'a1B2'.repeat(8))],
        ['Hugging Face token', join('hf', '_', 'a1B2'.repeat(9))],
        ['cloud key', join('AKIA', 'ABCDEFGH12345678')],
        ['private key', join('-----BEGIN RSA ', 'PRIVATE KEY-----')],
        ['assigned secret', join('const password = "', 'hunter2hunter2', '";')],
        ['email address', join('write to jane.roe', '@', 'somemail.com')],
        ['user folder path', join('C:', '/Users/', 'jroe/Documents/a.txt')],
        ['user folder path', join('D:', '\\\\Users\\\\', 'jroe\\\\a.txt')],
    ])('finds a %s', (rule, text) => {
        expect(rulesIn(text)).toEqual([rule]);
    });

    it.each([
        join('Co-Authored-By: Someone <noreply', '@', 'anthropic.com>'),
        join('author 1+someone', '@', 'users.noreply.github.com'),
        join('user', '@', 'example.com'),
        join('C:', '\\Users\\me\\AppData\\Local'),
        join('C:', '\\Users\\you\\Downloads'),
        join('C:', '/Users/<name>/file'),
        join('API_KEY = "', 'your-secret-key', '"'),
        join('API-Key": "', 'test-secret-key', '"'),
        'D:\\Photos\\2020\\photo.jpg',
        '"@types/node": "^22.0.0"',
    ])('lets the placeholder or ordinary text pass: %s', (text) => {
        expect(rulesIn(text)).toEqual([]);
    });

    it('reports the line, and never the value itself', () => {
        const value = join('jane.roe', '@', 'somemail.com');

        const found = findPrivateValues(`first\nsecond ${value}\n`);

        expect(found).toEqual([{ line: 2, rule: 'email address' }]);
    });
});

// Starts real git processes, which take seconds on a busy machine.
describe('checkRepository', { timeout: 30_000 }, () => {
    let repo = '';
    afterEach(() => fs.rmSync(repo, { recursive: true, force: true }));

    const write = (name: string, content: string | Buffer) => fs.writeFileSync(path.join(repo, name), content);
    const git = (...args: string[]) => execFileSync('git', args, { cwd: repo });
    const secretLine = join('mail jane.roe', '@', 'somemail.com');

    it('checks tracked and new files, but not ignored or binary ones', () => {
        repo = fs.mkdtempSync(path.join(os.tmpdir(), 'privacy-'));
        git('init', '--quiet');
        write('.gitignore', 'ignored.txt\n');
        write('tracked.txt', secretLine);
        git('add', 'tracked.txt', '.gitignore');
        write('new.txt', secretLine);
        write('ignored.txt', secretLine);
        write('picture.bin', Buffer.concat([Buffer.from([0, 1, 2]), Buffer.from(secretLine)]));
        write('package-lock.json', secretLine);

        const problems = checkRepository(repo);

        expect(problems.sort()).toEqual(['new.txt:1: email address', 'tracked.txt:1: email address']);
    });

    it('passes over a tracked file that was removed from disk', () => {
        repo = fs.mkdtempSync(path.join(os.tmpdir(), 'privacy-'));
        git('init', '--quiet');
        write('gone.txt', secretLine);
        git('add', 'gone.txt');
        fs.rmSync(path.join(repo, 'gone.txt'));

        expect(checkRepository(repo)).toEqual([]);
    });
});
