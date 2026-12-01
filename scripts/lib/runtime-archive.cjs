'use strict';
/**
 * Turns a collected AI runtime folder into the files of a release: one zip, numbered parts when it is too large
 * for a single release file, and a checksum for each. The folder is only read, never changed.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const PART_BYTES = 1.5 * 1024 * 1024 * 1024; // a release file must stay under 2 GiB
const READ_BYTES = 10 * 1024 * 1024;
const SAM3_WEIGHTS = ['sam3.pt', 'sam3_model.safetensors'];
// Without a CUDA card, SAM 3 is loaded from the folder holding `sam3_model.safetensors`, which also needs these.
const SAM3_CPU_SETTINGS = [
    'config.json', 'merges.txt', 'processor_config.json', 'special_tokens_map.json',
    'tokenizer.json', 'tokenizer_config.json', 'vocab.json',
];
// The only model files a release carries; whatever else sits in the staged `models/` folder stays out.
const SAM3_MODEL_FILES = [...SAM3_WEIGHTS, ...SAM3_CPU_SETTINGS];
const SAM3_LICENCE_ENTRY = './models/SAM3-LICENSE.txt';

/** Windows ships bsdtar, which can write zip files; a GNU tar found first on PATH cannot. */
function tarProgram() {
    return process.platform === 'win32'
        ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
        : 'bsdtar';
}

/** The app joins every part it finds, so leftovers of an earlier archive must never sit beside a new one. */
function refuseEarlierArchive(zipPath) {
    const folder = path.dirname(zipPath);
    const name = path.basename(zipPath);
    const earlier = fs.existsSync(folder) ? fs.readdirSync(folder).filter(file => file.startsWith(name)) : [];
    if (earlier.length > 0) {
        throw new Error(`${folder} already holds ${earlier.join(', ')}; move it away first`);
    }
}

/**
 * The SAM 3 licence requires a copy of itself with the weights. Writes that copy under `additions` and returns
 * the tar arguments that add it, or none when there are no SAM 3 weights.
 */
function sam3LicenceArguments(stagingDir, modelNames, additions) {
    if (!SAM3_WEIGHTS.some(name => modelNames.includes(name))) return [];

    const packages = path.join(stagingDir, 'lib', 'site-packages');
    const info = fs.readdirSync(packages).find(name => /^sam3-.*\.dist-info$/.test(name));
    const licence = info && path.join(packages, info, 'licenses', 'LICENSE');
    if (!licence || !fs.existsSync(licence)) {
        throw new Error('The SAM 3 weights are staged but the sam3 package has no licence file to send with them');
    }
    fs.mkdirSync(path.join(additions, 'models'));
    fs.copyFileSync(licence, path.join(additions, SAM3_LICENCE_ENTRY));
    return ['-C', additions, SAM3_LICENCE_ENTRY];
}

function writeZip(stagingDir, zipPath) {
    const modelsDir = path.join(stagingDir, 'models');
    const modelNames = fs.existsSync(modelsDir) ? fs.readdirSync(modelsDir) : [];
    const otherModels = modelNames.filter(name => !SAM3_MODEL_FILES.includes(name));
    const excluded = ['__pycache__', ...otherModels.map(name => `./models/${name}`)];
    const additions = fs.mkdtempSync(path.join(os.tmpdir(), 'runtime-additions-'));
    try {
        const licence = sam3LicenceArguments(stagingDir, modelNames, additions);
        fs.mkdirSync(path.dirname(zipPath), { recursive: true });
        execFileSync(tarProgram(), [
            '-a', '-c', '-f', zipPath,
            ...excluded.flatMap(pattern => ['--exclude', pattern]),
            '-C', stagingDir, '.',
            ...licence,
        ], { stdio: 'inherit' });
    } finally {
        fs.rmSync(additions, { recursive: true, force: true });
    }
}

function readInChunks(file, start, length, onChunk) {
    const buffer = Buffer.alloc(Math.min(READ_BYTES, length));
    const source = fs.openSync(file, 'r');
    try {
        let done = 0;
        while (done < length) {
            const read = fs.readSync(source, buffer, 0, Math.min(buffer.length, length - done), start + done);
            if (read === 0) throw new Error(`${file} ended early`);
            onChunk(buffer.subarray(0, read));
            done += read;
        }
    } finally {
        fs.closeSync(source);
    }
}

/**
 * @returns {string[]} the parts `<file>.001`, `<file>.002`, … written beside the file, or none when it fits in one
 */
function splitIntoParts(file, partBytes) {
    const size = fs.statSync(file).size;
    if (size <= partBytes) return [];

    const count = Math.ceil(size / partBytes);
    if (count > 999) throw new Error(`${count} parts do not fit the three-digit part names`);

    return Array.from({ length: count }, (_, index) => {
        const part = `${file}.${String(index + 1).padStart(3, '0')}`;
        const start = index * partBytes;
        const target = fs.openSync(part, 'w');
        try {
            readInChunks(file, start, Math.min(partBytes, size - start), chunk => fs.writeFileSync(target, chunk));
        } finally {
            fs.closeSync(target);
        }
        return part;
    });
}

function sha256(file) {
    const hash = crypto.createHash('sha256');
    readInChunks(file, 0, fs.statSync(file).size, chunk => hash.update(chunk));
    return hash.digest('hex');
}

/**
 * @param {string} stagingDir the collected runtime (`lib/site-packages`, `models`, `bin`)
 * @param {string} zipPath where to write the zip; its folder must not hold an earlier archive of that name
 * @returns {{files: string[], checksums: string}} the files to upload (the parts, or the zip itself) and the
 *   checksum list, which covers the whole zip and every part
 */
function packRuntime(stagingDir, zipPath, partBytes = PART_BYTES) {
    const packages = path.join(stagingDir, 'lib', 'site-packages');
    if (!fs.existsSync(packages) || fs.readdirSync(packages).length === 0) {
        throw new Error(`Nothing to pack: ${packages} (site-packages) is missing or empty`);
    }
    const zip = path.resolve(zipPath);
    refuseEarlierArchive(zip);

    writeZip(path.resolve(stagingDir), zip);
    const parts = splitIntoParts(zip, partBytes);

    const checksums = `${zip}.sha256`;
    const lines = [zip, ...parts].map(file => `${sha256(file)}  ${path.basename(file)}`);
    fs.writeFileSync(checksums, `${lines.join('\n')}\n`);

    return { files: parts.length > 0 ? parts : [zip], checksums };
}

module.exports = { packRuntime, splitIntoParts, tarProgram };
