/**
 * Counts, per source file, the colours that bypass the design tokens: Tailwind palette classes (`bg-gray-800`, `text-indigo-400`),
 * `white`/`black` classes (`text-white`, `bg-black/50`) and raw colour values (`#1f2937`, `rgba(...)`).
 * Used by the token guard test (counts may only fall) and by `npm run tokens:baseline`, which records the current counts.
 */
const fs = require('node:fs');
const path = require('node:path');

const PALETTE = /\b(?:bg|text|border|ring|from|to|via|fill|stroke|divide|outline|shadow|accent|decoration|placeholder|caret)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g;
const WHITE_BLACK = /\b(?:bg|text|border|ring|from|to|via|fill|stroke|divide|outline|shadow|accent|decoration|placeholder|caret)-(?:white|black)\b/g;
const RAW = /(?<![\w&/])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b|\b(?:rgba?|hsla?)\(/g;

const SOURCE = /\.(?:tsx?|css)$/;

function listFiles(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return entry.name === 'python' ? [] : listFiles(full);
        return SOURCE.test(entry.name) ? [full] : [];
    });
}

function countIn(text, pattern) {
    return (text.match(pattern) || []).length;
}

/** { 'src/path/File.tsx': { palette, whiteBlack, raw } } for every file under src/ that has at least one. */
function scan(root) {
    const counts = {};
    for (const file of listFiles(path.join(root, 'src'))) {
        const relative = path.relative(root, file).split(path.sep).join('/');
        if (relative === 'src/styles/tokens.css') continue; // where the token values themselves are defined
        const text = fs.readFileSync(file, 'utf8');
        const entry = { palette: countIn(text, PALETTE), whiteBlack: countIn(text, WHITE_BLACK), raw: countIn(text, RAW) };
        if (entry.palette || entry.whiteBlack || entry.raw) counts[relative] = entry;
    }
    return counts;
}

module.exports = { scan };

/** Files where raw colours are allowed: colours drawn on photographs (transform handles, masks, canvas guides, user-picked fill and tint colours). */
const ALLOWED_RAW = [
    'src/components/TransformBox.tsx',
    'src/components/MaskEditorOverlay.tsx',
    'src/hooks/useCreativeCanvas.ts',
    'src/components/CreativeOperationsBar.tsx',
];

if (require.main === module) {
    const root = path.resolve(__dirname, '../..');
    const counts = scan(root);
    if (process.argv.includes('--write')) {
        const baselineFile = path.join(root, 'scripts/dev/palette-baseline.json');
        fs.writeFileSync(baselineFile, JSON.stringify({ allowedRaw: ALLOWED_RAW, files: counts }, null, 2) + '\n');
        console.log('Baseline written to scripts/dev/palette-baseline.json');
    }

    const total = key => Object.values(counts).reduce((sum, entry) => sum + entry[key], 0);
    console.log(`palette ${total('palette')}, white/black ${total('whiteBlack')}, raw ${total('raw')}, in ${Object.keys(counts).length} files`);
    const rawFiles = Object.entries(counts).filter(([, entry]) => entry.raw > 0).sort((a, b) => b[1].raw - a[1].raw);
    for (const [file, entry] of rawFiles) console.log(String(entry.raw).padStart(4), file);
}
