'use strict';
/**
 * Fails when a file that is in the repository, or about to be added to it, holds a key, an email address or a
 * Windows user folder path. It reports the file, line and kind only: the value must not reach a log.
 *
 * It cannot know the names of people or photo folders. Use made-up ones in code, tests and documents.
 */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

/** Each rule: a name and a pattern whose first capture, if it has one, is the part that may be a placeholder. */
const RULES = [
    ['GitHub token', /gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}/g],
    ['API key', /\bsk-(?:ant-)?[A-Za-z0-9_-]{24,}/g],
    ['Hugging Face token', /\bhf_[A-Za-z0-9]{30,}/g],
    ['cloud key', /\bAKIA[0-9A-Z]{16}\b|\bAIza[0-9A-Za-z_-]{35}/g],
    ['chat token', /\bxox[abprs]-[A-Za-z0-9-]{20,}/g],
    ['private key', /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/g],
    ['web token', /\beyJ[A-Za-z0-9_-]{15,}\.eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/g],
    [
        'assigned secret',
        /\b(?:api[_-]?key|secret|passw(?:or)?d|auth[_-]?token|access[_-]?token)\b["']?\s*[:=]\s*["']([^"'\s${}<>]{12,})["']/gi,
    ],
    ['email address', /[A-Za-z0-9._%+-]+@((?:[A-Za-z0-9-]+\.)+(?:com|net|org|io|me))\b/g],
    ['user folder path', /[A-Za-z]:[\\/]{1,4}Users[\\/]{1,4}([A-Za-z0-9._-]+)/gi],
];

/** Captured parts that are not private. */
const PLACEHOLDERS = {
    'assigned secret': /^(?:your|test)[-_]/i,
    'email address': /(?:^|\.)(?:example\.(?:com|net|org)|users\.noreply\.github\.com|anthropic\.com)$/i,
    'user folder path': /^(?:me|you|test|user|public)$/i,
};

const SKIPPED_FILES = /(?:^|\/)package-lock\.json$/; // generated, and full of package authors' addresses

/** @param {string} text @returns {{line: number, rule: string}[]} one entry for each kind found on a line */
function findPrivateValues(text) {
    const found = [];
    text.split('\n').forEach((content, index) => {
        for (const [rule, pattern] of RULES) {
            const isPrivate = [...content.matchAll(pattern)].some((match) => !PLACEHOLDERS[rule]?.test(match[1] ?? ''));
            if (isPrivate) found.push({ line: index + 1, rule });
        }
    });
    return found;
}

/** @param {string} root @returns {string[]} tracked files, and new ones that are not ignored */
function listRepositoryFiles(root) {
    const listed = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
        cwd: root,
        maxBuffer: 64 * 1024 * 1024,
    });
    return listed.toString('utf8').split('\0').filter((name) => name && !SKIPPED_FILES.test(name));
}

/** The file's text, or null when it is not there or is not a text file. */
function readText(file) {
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return null;
    const data = fs.readFileSync(file);
    return data.subarray(0, 8000).includes(0) ? null : data.toString('utf8');
}

/** @param {string} root @returns {string[]} "file:line: kind" for everything found */
function checkRepository(root) {
    return listRepositoryFiles(root).flatMap((name) => {
        const text = readText(path.join(root, name));
        return text === null ? [] : findPrivateValues(text).map(({ line, rule }) => `${name}:${line}: ${rule}`);
    });
}

module.exports = { findPrivateValues, checkRepository };

if (require.main === module) {
    const problems = checkRepository(path.resolve(__dirname, '../..'));
    if (problems.length > 0) {
        for (const problem of problems) console.error(`  - ${problem}`);
        console.error('Replace these with made-up values or placeholders. A real key that was committed must be revoked.');
        process.exit(1);
    }
    console.log('No keys, email addresses or user folder paths found.');
}
