/**
 * Draws SahaFit's own program cover, public/images/programs/sahafit-cover.webp (1280×720): the brand's night gradient,
 * a gold glow and the gold dumbbell of the exercise tiles (ExerciseThumbnail). It stands in for the free-exercise-db
 * photos, whose rights are not established (THIRD_PARTY_NOTICES.md), on the generated programs' covers, on the share
 * image and wherever a stored cover still points at that dataset (features/programs/lib/program-cover.ts).
 *
 * Usage: node scripts/program-cover.mjs
 *
 * Drawn from scratch, nothing copied: the dumbbell is lucide's "dumbbell" icon (ISC licence, like lucide-react).
 */
import fs from "fs";
import path from "path";

import sharp from "sharp";

const WIDTH = 1280;
const HEIGHT = 720;
const OUTPUT = path.join(process.cwd(), "public", "images", "programs", "sahafit-cover.webp");

// lucide-react 0.487 "dumbbell", on its 24×24 grid
const DUMBBELL = [
  "M14.4 14.4 9.6 9.6",
  "M18.657 21.485a2 2 0 1 1-2.829-2.828l-1.767 1.768a2 2 0 1 1-2.829-2.829l6.364-6.364a2 2 0 1 1 2.829 2.829l-1.768 1.767a2 2 0 1 1 2.828 2.829z",
  "m21.5 21.5-1.4-1.4",
  "M3.9 3.9 2.5 2.5",
  "M6.404 12.768a2 2 0 1 1-2.829-2.829l1.768-1.767a2 2 0 1 1-2.828-2.829l2.828-2.828a2 2 0 1 1 2.829 2.828l1.767-1.768a2 2 0 1 1 2.829 2.829z",
];
const ICON = 300;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <defs>
    <linearGradient id="night" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1c1917"/>
      <stop offset="0.5" stop-color="#231b12"/>
      <stop offset="1" stop-color="#3b2410"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#f59e0b" stop-opacity="0.32"/>
      <stop offset="1" stop-color="#f59e0b" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#night)"/>
  <circle cx="${WIDTH / 2}" cy="${HEIGHT / 2}" r="360" fill="url(#glow)"/>
  <g transform="translate(${(WIDTH - ICON) / 2} ${(HEIGHT - ICON) / 2}) scale(${ICON / 24})" fill="none" stroke="#fbbf24" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
    ${DUMBBELL.map((d) => `<path d="${d}"/>`).join("\n    ")}
  </g>
</svg>`;

fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
await sharp(Buffer.from(svg)).webp({ quality: 88 }).toFile(OUTPUT);
console.log(`${path.relative(process.cwd(), OUTPUT)}  ${WIDTH}×${HEIGHT}  ${Math.round(fs.statSync(OUTPUT).size / 1024)} KB`);
