// Regenerates the PWA icons from the NestFund coin-in-a-nest mark. Run with: npm run icons
// Needs `sharp` (installed as an optional dependency of Next.js). The generated PNGs are committed, so this is only
// needed when the artwork changes.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '..', 'public');
fs.mkdirSync(path.join(root, 'icons'), { recursive: true });

const GREEN = '#1d5a40';
const mark = `
  <circle cx="32" cy="24" r="9.5" fill="#d9ae4a"/>
  <circle cx="32" cy="24" r="6.2" fill="none" stroke="#8a6418" stroke-width="1.8"/>
  <path d="M13 35c3 13 12 19 19 19s16-6 19-19" fill="none" stroke="#f1ebdc" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M20 38c3 7 7 10.5 12 10.5s9-3.5 12-10.5" fill="none" stroke="#f1ebdc" stroke-opacity="0.65" stroke-width="3" stroke-linecap="round"/>`;

/** `radius`: corner radius of the tile (0 = full-bleed square, which maskable and iOS icons need). `scale`: size of the mark. */
const svg = ({ radius, scale }) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="${radius}" fill="${GREEN}"/>
  <g transform="translate(32 31) scale(${scale}) translate(-32 -31)">${mark}</g>
</svg>`;

const targets = [
  // "any" icons: the rounded tile, as in icon.svg.
  { file: 'icons/icon-192.png', size: 192, radius: 14, scale: 1 },
  { file: 'icons/icon-512.png', size: 512, radius: 14, scale: 1 },
  // Maskable: full-bleed, with the mark inside the central 80% "safe zone" so any mask shape keeps it intact.
  { file: 'icons/maskable-512.png', size: 512, radius: 0, scale: 0.78 },
  // iOS home screen: opaque square (iOS rounds it itself).
  { file: 'apple-touch-icon.png', size: 180, radius: 0, scale: 1.05 },
];

for (const t of targets) {
  await sharp(Buffer.from(svg(t)), { density: 384 })
    .resize(t.size, t.size)
    .flatten(t.radius === 0 ? { background: GREEN } : false) // the full-bleed icons must be fully opaque
    .png({ compressionLevel: 9 })
    .toFile(path.join(root, t.file));
  console.log('wrote', t.file);
}
