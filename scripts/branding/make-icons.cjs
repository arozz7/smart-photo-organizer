/**
 * Makes the app's icon files from the approved artwork in docs/branding/icons. Run: node scripts/branding/make-icons.cjs
 * Writes build/icon-1024.png (installer), build/icon.ico (the exe and shortcuts) and public/icon.png (window, splash, loading screen).
 * Sizes of 32 px and below use the small artwork (the aperture alone); larger sizes use the full camera.
 */
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const ICON_SIZES = [16, 24, 32, 48, 64, 128, 256];
const SMALL_MAX = 32;
const WINDOW_ICON_SIZE = 512;
const INSTALLER_ICON_SIZE = 1024;

/** One PNG of the icon at `size` px. The SVG is rasterised at a density high enough for the largest size, then scaled once. */
async function renderIcon(svgDir, size) {
    const file = size <= SMALL_MAX ? 'spo-app-icon-small.svg' : 'spo-app-icon-light.svg';
    return sharp(path.join(svgDir, file), { density: 384 }).resize(size, size).png().toBuffer();
}

/** An .ico holding a PNG for each size (Windows reads PNG-compressed entries; 256 is stored as 0 in the header). */
async function buildIco(svgDir, sizes) {
    const images = await Promise.all(sizes.map(size => renderIcon(svgDir, size)));
    const header = Buffer.alloc(6);
    header.writeUInt16LE(1, 2); // type: icon
    header.writeUInt16LE(images.length, 4);
    let offset = header.length + images.length * 16;
    const entries = images.map((image, i) => {
        const entry = Buffer.alloc(16);
        const dimension = sizes[i] >= 256 ? 0 : sizes[i];
        entry[0] = dimension;
        entry[1] = dimension;
        entry.writeUInt16LE(1, 4); // colour planes
        entry.writeUInt16LE(32, 6); // bits per pixel
        entry.writeUInt32LE(image.length, 8);
        entry.writeUInt32LE(offset, 12);
        offset += image.length;
        return entry;
    });
    return Buffer.concat([header, ...entries, ...images]);
}

async function makeIcons({ svgDir, buildDir, publicDir }) {
    fs.mkdirSync(buildDir, { recursive: true });
    fs.mkdirSync(publicDir, { recursive: true });
    fs.writeFileSync(path.join(buildDir, 'icon-1024.png'), await renderIcon(svgDir, INSTALLER_ICON_SIZE));
    fs.writeFileSync(path.join(buildDir, 'icon.ico'), await buildIco(svgDir, ICON_SIZES));
    fs.writeFileSync(path.join(publicDir, 'icon.png'), await renderIcon(svgDir, WINDOW_ICON_SIZE));
}

module.exports = { ICON_SIZES, renderIcon, buildIco, makeIcons };

if (require.main === module) {
    const root = path.resolve(__dirname, '../..');
    makeIcons({ svgDir: path.join(root, 'docs/branding/icons'), buildDir: path.join(root, 'build'), publicDir: path.join(root, 'public') })
        .then(() => console.log('Icons written to build/ and public/'))
        .catch(error => { console.error(error); process.exit(1); });
}
