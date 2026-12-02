// Regenerates the PWA icons from the NestFund four-tile azulejo mark. Run with: npm run icons
// Needs `sharp` (installed as an optional dependency of Next.js). The generated PNGs are committed, so this is only
// needed when the artwork changes.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '..', 'public');
fs.mkdirSync(path.join(root, 'icons'), { recursive: true });

const BLUE = '#1f3fae';
const mark = `
  <path d="M8 8h22A22 22 0 0 1 8 30Z" fill="#ffffff"/>
  <path d="M56 8v22A22 22 0 0 1 34 8Z" fill="#ffffff"/>
  <path d="M56 56H34A22 22 0 0 1 56 34Z" fill="#ffffff"/>
  <path d="M8 56V34A22 22 0 0 1 30 56Z" fill="#ffffff"/>
  <circle cx="32" cy="32" r="9" fill="#f2c230"/>`;

/** `radius`: corner radius of the tile (0 = full-bleed square, which maskable and iOS icons need). `scale`: size of the mark. */
const svg = ({ radius, scale }) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="${radius}" fill="${BLUE}"/>
  <g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${mark}</g>
</svg>`;

const targets = [
  // "any" icons: the square tile, as in icon.svg.
  { file: 'icons/icon-192.png', size: 192, radius: 0, scale: 1 },
  { file: 'icons/icon-512.png', size: 512, radius: 0, scale: 1 },
  // Maskable: full-bleed, with the mark inside the central 80% "safe zone" so any mask shape keeps it intact.
  { file: 'icons/maskable-512.png', size: 512, radius: 0, scale: 0.75 },
  // iOS home screen: opaque square (iOS rounds it itself).
  { file: 'apple-touch-icon.png', size: 180, radius: 0, scale: 1.05 },
];

for (const t of targets) {
  await sharp(Buffer.from(svg(t)), { density: 384 })
    .resize(t.size, t.size)
    .flatten(t.radius === 0 ? { background: BLUE } : false) // the full-bleed icons must be fully opaque
    .png({ compressionLevel: 9 })
    .toFile(path.join(root, t.file));
  console.log('wrote', t.file);
}
