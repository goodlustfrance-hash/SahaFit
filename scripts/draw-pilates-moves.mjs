/**
 * Draws the picture of every Pilates mat move (public/images/pilates/moves/<slug>.webp, 640×480): the same SahaFit
 * figure on a mat, in the key position of the move. Poses are written as joint angles below; run again after a change:
 *   node scripts/draw-pilates-moves.mjs            all moves
 *   node scripts/draw-pilates-moves.mjs --sheet    plus a contact sheet of every move (scratch file in the system temp dir)
 *
 * Angles are in degrees, counter-clockwise from "pointing right" (90 = up, -90 = down). A pose gives the hip position,
 * the two parts of the torso (lower back, upper back) and the head from the hip upwards, then each arm (upper arm,
 * forearm) from the shoulder and each leg (thigh, shin, foot) from the hip. "near" limbs are drawn in front of the body.
 */
import fs from "fs";
import os from "os";
import path from "path";

import sharp from "sharp";

const OUT = path.join(process.cwd(), "public", "images", "pilates", "moves");
const W = 640;
const H = 480;
const FLOOR = 396;

const LEN = { lower: 58, upper: 62, neck: 20, head: 27, upperArm: 60, forearm: 56, thigh: 90, shin: 84, foot: 24 };

const rad = (deg) => (deg * Math.PI) / 180;
const step = ([x, y], length, deg) => [x + length * Math.cos(rad(deg)), y - length * Math.sin(rad(deg))];
const pt = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/** One pose: every angle, see the header. `prone`: face down (the face looks the other way). */
const POSES = {
  "sf-pilates-breathing": {
    hip: [372, 372],
    torso: [180, 180],
    head: 180,
    near: { arm: [-12, 62], leg: [56, -62, 0] },
    far: { arm: [-20, 50], leg: [60, -60, 0] },
  },
  "sf-pilates-pelvic-curl": {
    hip: [360, 318],
    torso: [204, 200],
    head: 180,
    near: { arm: [-4, -4], leg: [22, -76, 0] },
    far: { arm: [-8, -6], leg: [25, -74, 0] },
  },
  "sf-pilates-chest-lift": {
    hip: [372, 372],
    torso: [180, 140],
    head: 128,
    near: { arm: [112, 222], leg: [56, -62, 0] },
    far: { arm: [104, 214], leg: [60, -60, 0] },
  },
  "sf-pilates-toe-taps": {
    hip: [372, 372],
    torso: [180, 180],
    head: 180,
    near: { arm: [-4, -4], leg: [90, 0, 0] },
    far: { arm: [-8, -6], leg: [66, -58, 0] },
  },
  "sf-pilates-hundred": {
    hip: [372, 372],
    torso: [180, 146],
    head: 132,
    near: { arm: [-6, -6], leg: [42, 40, 38] },
    far: { arm: [-16, -16], leg: [46, 44, 42] },
  },
  "sf-pilates-half-roll-back": {
    hip: [300, 374],
    torso: [128, 104],
    head: 74,
    near: { arm: [2, 2], leg: [40, -62, 0] },
    far: { arm: [-4, -4], leg: [44, -60, 0] },
  },
  "sf-pilates-roll-up": {
    hip: [250, 374],
    torso: [62, 30],
    head: 6,
    near: { arm: [-6, -10], leg: [0, 0, 84] },
    far: { arm: [-12, -14], leg: [1, 1, 82] },
  },
  "sf-pilates-leg-circles": {
    hip: [372, 372],
    torso: [180, 180],
    head: 180,
    near: { arm: [-4, -4], leg: [84, 84, 84] },
    far: { arm: [-8, -6], leg: [-1, -1, 50] },
  },
  "sf-pilates-rolling-like-a-ball": {
    hip: [320, 374],
    torso: [112, 92],
    head: 54,
    near: { arm: [-18, -78], leg: [60, -98, -20] },
    far: { arm: [-26, -84], leg: [64, -96, -20] },
  },
  "sf-pilates-single-leg-stretch": {
    hip: [380, 372],
    torso: [180, 146],
    head: 132,
    near: { arm: [-24, 40], leg: [104, 0, -10] },
    far: { arm: [-6, 20], leg: [28, 28, 26] },
  },
  "sf-pilates-double-leg-stretch": {
    hip: [390, 372],
    torso: [180, 148],
    head: 134,
    near: { arm: [160, 162], leg: [34, 34, 32] },
    far: { arm: [166, 168], leg: [37, 37, 35] },
  },
  "sf-pilates-scissors": {
    hip: [372, 372],
    torso: [180, 146],
    head: 132,
    near: { arm: [38, 60], leg: [84, 84, 84] },
    far: { arm: [30, 52], leg: [14, 14, 12] },
  },
  "sf-pilates-criss-cross": {
    hip: [380, 372],
    torso: [180, 138],
    head: 120,
    near: { arm: [118, 226], leg: [98, 0, -6] },
    far: { arm: [86, 200], leg: [24, 24, 22] },
  },
  "sf-pilates-spine-stretch-forward": {
    hip: [250, 374],
    torso: [84, 46],
    head: -10,
    near: { arm: [-12, -12], leg: [0, 0, 84] },
    far: { arm: [-18, -18], leg: [1, 1, 82] },
  },
  "sf-pilates-saw": {
    hip: [260, 374],
    torso: [80, 46],
    head: 10,
    near: { arm: [-26, -30], leg: [0, 0, 84] },
    far: { arm: [152, 146], leg: [1, 1, 82] },
  },
  "sf-pilates-spine-twist": {
    hip: [280, 374],
    torso: [90, 92],
    head: 92,
    near: { arm: [2, 2], leg: [0, 0, 84] },
    far: { arm: [178, 178], leg: [1, 1, 82] },
  },
  "sf-pilates-swan": {
    hip: [400, 374],
    torso: [168, 128],
    head: 124,
    prone: true,
    near: { arm: [-40, -150], leg: [-2, -1, -6] },
    far: { arm: [-44, -146], leg: [0, 0, -4] },
  },
  "sf-pilates-swimming": {
    hip: [410, 370],
    torso: [176, 168],
    head: 160,
    prone: true,
    near: { arm: [168, 166], leg: [6, 6, 2] },
    far: { arm: [184, 184], leg: [-3, -3, -6] },
  },
  "sf-pilates-single-leg-kick": {
    hip: [410, 374],
    torso: [168, 140],
    head: 136,
    prone: true,
    near: { arm: [-88, 180], leg: [-1, 104, 90] },
    far: { arm: [-92, 182], leg: [0, 0, -4] },
  },
  "sf-pilates-double-leg-kick": {
    hip: [400, 374],
    torso: [178, 176],
    head: 176,
    prone: true,
    near: { arm: [-12, 6], leg: [-1, 116, 96] },
    far: { arm: [-16, 4], leg: [0, 112, 92] },
  },
  "sf-pilates-shoulder-bridge": {
    hip: [350, 316],
    torso: [204, 200],
    head: 180,
    near: { arm: [-4, -4], leg: [62, 62, 56] },
    far: { arm: [-8, -6], leg: [22, -76, 0] },
  },
  "sf-pilates-side-kick": {
    hip: [380, 374],
    torso: [178, 176],
    head: 172,
    near: { arm: [-10, -6], leg: [24, 24, 20] },
    far: { arm: [180, 180], leg: [-2, -2, -6] },
  },
  "sf-pilates-clam": {
    hip: [380, 374],
    torso: [178, 176],
    head: 172,
    near: { arm: [-10, -6], leg: [32, 219, 219] },
    far: { arm: [180, 180], leg: [-4, 184, 184] },
  },
  "sf-pilates-quadruped-reach": {
    hip: [380, 290],
    torso: [178, 178],
    head: 186,
    prone: true,
    near: { arm: [178, 178], leg: [0, 0, -4] },
    far: { arm: [-90, -90], leg: [-90, 0, -20] },
  },
  "sf-pilates-leg-pull-front": {
    hip: [350, 304],
    torso: [160, 160],
    head: 172,
    prone: true,
    near: { arm: [-90, -90], leg: [-6, -6, -10] },
    far: { arm: [-92, -92], leg: [-21, -21, -60] },
  },
  "sf-pilates-leg-pull-back": {
    hip: [350, 302],
    torso: [160, 160],
    head: 150,
    near: { arm: [-92, -92], leg: [30, 30, 24] },
    far: { arm: [-90, -90], leg: [-21, -21, -2] },
  },
  "sf-pilates-side-bend": {
    hip: [366, 266],
    torso: [150, 142],
    head: 132,
    near: { arm: [116, 164], leg: [-24, -24, -30] },
    far: { arm: [-90, -90], leg: [-28, -28, -34] },
  },
  "sf-pilates-push-up": {
    hip: [356, 330],
    torso: [168, 168],
    head: 176,
    prone: true,
    near: { arm: [-48, -134], leg: [-15, -15, -60] },
    far: { arm: [-52, -138], leg: [-16, -16, -60] },
  },
  "sf-pilates-mermaid": {
    hip: [300, 374],
    torso: [104, 128],
    head: 136,
    near: { arm: [104, 166], leg: [-4, 186, 186] },
    far: { arm: [-62, -86], leg: [-8, 182, 182] },
  },
  "sf-pilates-single-leg-teaser": {
    hip: [310, 374],
    torso: [122, 112],
    head: 104,
    near: { arm: [40, 42], leg: [46, 46, 44] },
    far: { arm: [34, 36], leg: [54, -66, 0] },
  },
  "sf-pilates-teaser": {
    hip: [310, 374],
    torso: [122, 112],
    head: 104,
    near: { arm: [40, 42], leg: [48, 48, 46] },
    far: { arm: [34, 36], leg: [51, 51, 49] },
  },
  "sf-pilates-neck-pull": {
    hip: [250, 374],
    torso: [74, 40],
    head: 12,
    near: { arm: [76, 166], leg: [0, 0, 84] },
    far: { arm: [64, 150], leg: [1, 1, 82] },
  },
  "sf-pilates-roll-over": {
    hip: [282, 262],
    torso: [254, 250],
    head: 196,
    near: { arm: [-4, -4], leg: [176, 178, 176] },
    far: { arm: [-8, -6], leg: [180, 182, 180] },
  },
  "sf-pilates-seal": {
    hip: [320, 374],
    torso: [112, 94],
    head: 56,
    near: { arm: [-30, -70], leg: [56, -104, -10] },
    far: { arm: [-36, -74], leg: [58, -100, -10] },
  },
  "sf-pilates-open-leg-rocker": {
    hip: [310, 374],
    torso: [116, 108],
    head: 96,
    near: { arm: [46, 54], leg: [60, 60, 58] },
    far: { arm: [40, 50], leg: [64, 64, 62] },
  },
  "sf-pilates-corkscrew": {
    hip: [372, 372],
    torso: [180, 180],
    head: 180,
    near: { arm: [-4, -4], leg: [72, 72, 72] },
    far: { arm: [-8, -6], leg: [76, 76, 76] },
  },
};

const SKIN = "#c98b62";
const SKIN_FAR = "#a86e4a";
const LEGGINGS = "#2a211b";
const LEGGINGS_FAR = "#4a3b30";
const HAIR = "#3b2416";

function figure(pose) {
  const hip = pose.hip;
  const mid = step(hip, LEN.lower, pose.torso[0]);
  const shoulder = step(mid, LEN.upper, pose.torso[1]);
  const neckEnd = step(shoulder, LEN.neck, pose.head);
  const head = step(neckEnd, LEN.head - 4, pose.head);
  // The face looks up from the spine (to the left when sitting facing right); face down when prone
  const face = pose.head + (pose.prone ? 90 : -90);
  const bun = step(step(head, 16, pose.head), -17, face);

  const limb = (from, angles, lengths) => {
    const points = [from];
    angles.forEach((angle, i) => points.push(step(points[points.length - 1], lengths[i], angle)));
    return points;
  };
  const arm = (side) => limb(shoulder, side.arm, [LEN.upperArm, LEN.forearm]);
  const leg = (side) => limb(hip, side.leg, [LEN.thigh, LEN.shin, LEN.foot]);
  const line = (a, b, color, width) =>
    `<path d="M${pt(a)} L${pt(b)}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" fill="none"/>`;
  const drawLeg = (points, near) =>
    line(points[0], points[1], near ? LEGGINGS : LEGGINGS_FAR, 34) +
    line(points[1], points[2], near ? LEGGINGS : LEGGINGS_FAR, 27) +
    line(points[2], points[3], near ? SKIN : SKIN_FAR, 12);
  const drawArm = (points, near) =>
    line(points[0], points[1], near ? SKIN : SKIN_FAR, 17) +
    line(points[1], points[2], near ? SKIN : SKIN_FAR, 15) +
    `<circle cx="${points[2][0].toFixed(1)}" cy="${points[2][1].toFixed(1)}" r="8.5" fill="${near ? SKIN : SKIN_FAR}"/>`;

  return [
    drawLeg(leg(pose.far), false),
    drawArm(arm(pose.far), false),
    // Torso: a smooth curve through the two parts of the back, top in gold, then the hips in the leggings colour
    `<path d="M${pt(hip)} Q${pt(mid)} ${pt(shoulder)}" stroke="url(#top)" stroke-width="50" stroke-linecap="round" fill="none"/>`,
    `<circle cx="${hip[0].toFixed(1)}" cy="${hip[1].toFixed(1)}" r="24" fill="${LEGGINGS}"/>`,
    line(shoulder, neckEnd, SKIN, 15),
    `<circle cx="${bun[0].toFixed(1)}" cy="${bun[1].toFixed(1)}" r="13" fill="${HAIR}"/>`,
    `<circle cx="${head[0].toFixed(1)}" cy="${head[1].toFixed(1)}" r="${LEN.head}" fill="${SKIN}"/>`,
    // Hair on the back half of the head
    `<path d="M${pt(step(head, LEN.head, face + 180 - 70))} A${LEN.head} ${LEN.head} 0 0 ${pose.prone ? 1 : 0} ${pt(step(head, LEN.head, face + 180 + 70))} Z" fill="${HAIR}" transform="rotate(0)"/>`,
    drawLeg(leg(pose.near), true),
    drawArm(arm(pose.near), true),
  ].join("");
}

function scene(pose) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fdf0dc"/><stop offset="1" stop-color="#f3cf9f"/></linearGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c98a4b"/><stop offset="1" stop-color="#9a6230"/></linearGradient>
    <linearGradient id="top" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="${H}"><stop offset="0" stop-color="#fbbf24"/><stop offset="1" stop-color="#d97706"/></linearGradient>
    <radialGradient id="glow" cx="0.78" cy="0.12" r="0.7"><stop offset="0" stop-color="#fffaf0" stop-opacity="0.9"/><stop offset="1" stop-color="#fffaf0" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#wall)"/>
  <rect width="${W}" height="${H}" fill="url(#glow)"/>
  <rect y="${FLOOR - 14}" width="${W}" height="${H - FLOOR + 14}" fill="url(#floor)"/>
  <path d="M40 ${FLOOR - 6} L600 ${FLOOR - 6} L620 ${FLOOR + 18} L20 ${FLOOR + 18} Z" fill="#284540"/>
  <path d="M20 ${FLOOR + 18} L620 ${FLOOR + 18} L620 ${FLOOR + 24} L20 ${FLOOR + 24} Z" fill="#14231f"/>
  <ellipse cx="${pose.hip[0]}" cy="${FLOOR - 2}" rx="150" ry="7" fill="#000" opacity="0.16"/>
  ${figure(pose)}
</svg>`;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const sheet = process.argv.includes("--sheet");
  const tiles = [];
  for (const [slug, pose] of Object.entries(POSES)) {
    const svg = Buffer.from(scene(pose));
    await sharp(svg)
      .webp({ quality: 82 })
      .toFile(path.join(OUT, `${slug}.webp`));
    if (sheet) tiles.push({ slug, png: await sharp(svg).resize(320, 240).png().toBuffer() });
  }
  console.log(`${Object.keys(POSES).length} pictures in ${path.relative(process.cwd(), OUT)}`);
  if (sheet) {
    const columns = 6;
    const rows = Math.ceil(tiles.length / columns);
    const file = path.join(os.tmpdir(), "pilates-moves-sheet.png");
    await sharp({ create: { width: columns * 320, height: rows * 260, channels: 3, background: "#ffffff" } })
      .composite(
        tiles.flatMap((tile, i) => [
          { input: tile.png, left: (i % columns) * 320, top: Math.floor(i / columns) * 260 },
          {
            input: Buffer.from(
              `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="20"><text x="6" y="15" font-size="13" font-family="sans-serif">${tile.slug.replace("sf-pilates-", "")}</text></svg>`,
            ),
            left: (i % columns) * 320,
            top: Math.floor(i / columns) * 260 + 240,
          },
        ]),
      )
      .png()
      .toFile(file);
    console.log(`Contact sheet: ${file}`);
  }
}

export { POSES };

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
