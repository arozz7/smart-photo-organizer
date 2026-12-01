import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { packRuntime, splitIntoParts, tarProgram } = require('../../../scripts/lib/runtime-archive.cjs');

let root = '';
const at = (...names: string[]) => path.join(root, ...names);
const write = (name: string, content: string) => {
    fs.mkdirSync(path.dirname(at(name)), { recursive: true });
    fs.writeFileSync(at(name), content);
};

beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'runtime-archive-')); });
afterEach(() => { fs.rmSync(root, { recursive: true, force: true }); });

describe('splitIntoParts', () => {
    it('writes numbered parts that join back into the file', () => {
        write('rt.zip', 'abcdefghij');

        const parts: string[] = splitIntoParts(at('rt.zip'), 4);

        expect(parts.map(part => path.basename(part))).toEqual(['rt.zip.001', 'rt.zip.002', 'rt.zip.003']);
        expect(parts.map(part => fs.readFileSync(part, 'utf8'))).toEqual(['abcd', 'efgh', 'ij']);
    });

    it('leaves a file that fits in one part alone', () => {
        write('rt.zip', 'abcd');

        expect(splitIntoParts(at('rt.zip'), 4)).toEqual([]);
        expect(fs.readdirSync(root)).toEqual(['rt.zip']);
    });
});

// These run the system's tar, which takes seconds to start on a busy machine.
describe('packRuntime', { timeout: 30_000 }, () => {
    const LICENCE = 'lib/site-packages/sam3-0.1.0.dist-info/licenses/LICENSE';

    const makeStaging = () => {
        write('staging/lib/site-packages/pkg/module.py', 'code');
        write('staging/lib/site-packages/pkg/__pycache__/module.cpython-312.pyc', 'cache');
        write('staging/models/sam3_model.safetensors', 'weights');
        write('staging/models/model.safetensors', 'weights');
        write(`staging/${LICENCE}`, 'SAM License');
    };
    const unpack = (zip: string) => {
        fs.mkdirSync(at('unpacked'));
        execFileSync(tarProgram(), ['-x', '-f', zip, '-C', at('unpacked')]);
    };
    const has = (name: string) => fs.existsSync(at('unpacked', name));

    it('zips the staged files without caches, with the SAM 3 licence beside its weights', () => {
        makeStaging();

        const { files } = packRuntime(at('staging'), at('out', 'rt.zip'), 1024 * 1024);
        unpack(files[0]);

        expect(has('lib/site-packages/pkg/module.py')).toBe(true);
        expect(has('models/sam3_model.safetensors')).toBe(true);
        expect(fs.readFileSync(at('unpacked', 'models', 'SAM3-LICENSE.txt'), 'utf8')).toBe('SAM License');
        expect(has('lib/site-packages/pkg/__pycache__')).toBe(false);
        expect(has('models/model.safetensors')).toBe(false);
        expect(fs.existsSync(at('staging', 'models', 'model.safetensors'))).toBe(true);
    });

    it('records a checksum for the zip and for every part', () => {
        makeStaging();

        const { files, checksums } = packRuntime(at('staging'), at('out', 'rt.zip'), 200);
        const lines = fs.readFileSync(checksums, 'utf8').trim().split('\n');

        expect(files.length).toBeGreaterThan(1);
        expect(lines).toHaveLength(files.length + 1);
        const first = createHash('sha256').update(fs.readFileSync(files[0])).digest('hex');
        expect(lines).toContain(`${first}  rt.zip.001`);
    });

    it('refuses to write over an earlier archive, whose extra parts the app would join on', () => {
        makeStaging();
        write('out/rt.zip.009', 'old part');

        expect(() => packRuntime(at('staging'), at('out', 'rt.zip'), 1024)).toThrow(/already/);
    });

    it('refuses a staging folder with no packages', () => {
        write('staging/models/sam3.pt', 'weights');

        expect(() => packRuntime(at('staging'), at('out', 'rt.zip'), 1024)).toThrow(/site-packages/);
    });

    it('takes only the models the app uses from the models folder', () => {
        // Without a CUDA card, SAM 3 loads its weights together with these files.
        const cpuSettings = [
            'config.json', 'merges.txt', 'processor_config.json', 'special_tokens_map.json',
            'tokenizer.json', 'tokenizer_config.json', 'vocab.json',
        ];
        makeStaging();
        cpuSettings.forEach(name => write(`staging/models/${name}`, 'settings'));
        write('staging/models/other_faces.onnx', 'model');
        write('staging/models/other_faces.onnx.data', 'weights');
        write('staging/models/snapshot/config.json', '{}');

        const { files } = packRuntime(at('staging'), at('out', 'rt.zip'), 1024 * 1024);
        unpack(files[0]);

        expect(fs.readdirSync(at('unpacked', 'models')).sort())
            .toEqual(['SAM3-LICENSE.txt', ...cpuSettings, 'sam3_model.safetensors'].sort());
        expect(fs.existsSync(at('staging', 'models', 'other_faces.onnx'))).toBe(true);
    });

    it('refuses to ship the SAM 3 weights without their licence', () => {
        write('staging/lib/site-packages/pkg/module.py', 'code');
        write('staging/models/sam3.pt', 'weights');

        expect(() => packRuntime(at('staging'), at('out', 'rt.zip'), 1024)).toThrow(/licen[cs]e/i);
    });
});
