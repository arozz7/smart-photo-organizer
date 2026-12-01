/**
 * Builds the AI runtime release files.
 *
 *   node scripts/build-runtime.js              collect the packages and models again, then pack them
 *   node scripts/build-runtime.js --zip-only   pack the folder collected last time, leaving it as it is
 *
 * A collection starts by emptying build-temp/runtime-staging, so use --zip-only to repack an existing runtime.
 */
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import runtimeArchive from './lib/runtime-archive.cjs';
import runtimeModelFiles from './lib/runtime-model-files.cjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const pythonRoot = path.join(__dirname, '../src/python');
const venvPath = path.join(pythonRoot, '.venv');
const sitePackages = path.join(venvPath, 'Lib', 'site-packages');
const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf-8'));
const version = packageJson.version;
const releaseDir = path.join(__dirname, `../release/${version}`);
const stagingDir = path.join(__dirname, '../build-temp/runtime-staging');
const zipPath = path.join(releaseDir, 'ai-runtime-win-x64.zip');

// Packages to include in the extreme-slim runtime (heavy ones)
const heavyPackages = [
    'torch',
    'torchvision',
    'torchaudio',
    'nvidia',
    'tensorrt',
    'tensorrt_libs',
    'tensorrt_bindings',
    'bitsandbytes',
    'basicsr',
    'realesrgan',
    'gfpgan',
    'transformers',
    'accelerate',
    'facexlib', // Dependency of gfpgan
    'addict',   // Dependency of basicsr
    'torchgen', // Required by torch 2.x
    'yaml',     // PyYAML (often needed by torchgen/torch)
    'jinja2',   // Required by torch
    'markupsafe', // Required by jinja2
    'sympy',    // Required by torch.utils._sympy
    'mpmath',   // Required by sympy
    'networkx', // Required by torch (sometimes)
    'filelock', // Required by torch
    'typing_extensions', // Required by torch
    'fsspec',   // Required by torch
    'sam3',     // Meta's official SAM 3 package (facebookresearch/sam3)
    'timm',     // Required by sam3's vision backbone
    'einops',   // Required by sam3 (not declared in its own install metadata)
    'triton',   // Required by sam3 (installed as the triton-windows package on Windows)
    'ftfy',     // Required by sam3's text tokenizer
    'iopath',   // Required by sam3
    'portalocker', // Required by sam3 (iopath dependency)
    'pycocotools', // Required by sam3's inference-time import chain (not declared)
];

function collectRuntime() {
    // 1. Setup staging area (empties it)
    if (fs.existsSync(stagingDir)) {
        fs.rmSync(stagingDir, { recursive: true, force: true });
    }
    fs.mkdirSync(path.join(stagingDir, 'lib/site-packages'), { recursive: true });
    fs.mkdirSync(path.join(stagingDir, 'bin'), { recursive: true });

    // 2. Collect site-packages
    console.log('Collecting heavy libraries...');
    heavyPackages.forEach(pkg => {
        // Most packages are a directory; some (e.g. typing_extensions) ship as a
        // single top-level .py module instead — check both forms.
        const pkgDirPath = path.join(sitePackages, pkg);
        const pkgFilePath = path.join(sitePackages, `${pkg}.py`);

        if (fs.existsSync(pkgDirPath)) {
            console.log(`Copying ${pkg}...`);
            fs.cpSync(pkgDirPath, path.join(stagingDir, 'lib/site-packages', pkg), { recursive: true });
        } else if (fs.existsSync(pkgFilePath)) {
            console.log(`Copying ${pkg}.py (single-file module)...`);
            fs.copyFileSync(pkgFilePath, path.join(stagingDir, 'lib/site-packages', `${pkg}.py`));
        } else {
            console.warn(`Warning: Package ${pkg} not found in site-packages.`);
            return;
        }

        // Also copy .dist-info if it exists for metadata
        const distInfo = fs.readdirSync(sitePackages).find(f => f.startsWith(pkg.replace('-', '_')) && f.endsWith('.dist-info'));
        if (distInfo) {
            fs.cpSync(path.join(sitePackages, distInfo), path.join(stagingDir, 'lib/site-packages', distInfo), { recursive: true });
        }
    });

    // 2b. Collect AI model files (ONNX etc.)
    const modelsDir = path.join(__dirname, '../models');
    if (fs.existsSync(modelsDir)) {
        console.log('Copying AI model files...');
        const skippedModelFiles = runtimeModelFiles.modelFilesToSkip(fs.readdirSync(modelsDir));
        for (const name of skippedModelFiles) {
            const sizeMiB = Math.round(fs.statSync(path.join(modelsDir, name)).size / 1048576);
            console.log(`Leaving out ${name} (${sizeMiB} MiB): a duplicate the CPU SAM 3 provider recreates on first use.`);
        }
        fs.cpSync(modelsDir, path.join(stagingDir, 'models'), {
            recursive: true,
            filter: (source) => !(path.resolve(path.dirname(source)) === path.resolve(modelsDir) && skippedModelFiles.includes(path.basename(source))),
        });
    } else {
        console.warn('Warning: models/ directory not found. The SAM 3 weights will be missing from the runtime.');
    }
}

console.log('--- AI Runtime Packager ---');

if (!process.argv.includes('--zip-only')) {
    collectRuntime();
}

console.log(`Packing ${stagingDir}...`);
const { files, checksums } = runtimeArchive.packRuntime(stagingDir, zipPath);
console.log('Release files:');
files.forEach(file => console.log(`  ${file}`));
console.log(`Checksums: ${checksums}`);
