/**
 * Puts a photo in place as SahaFit's Pilates picture, in the two formats the app uses:
 *   public/images/pilates/cover.webp  1280×720  banner of the Pilates page, the builder's Pilates card, the programs page
 *                                               and the Pilates programs' cover
 *   public/images/home/pilates.webp   640×800   Pilates tile of the home page and of /decouvrir
 *
 * Usage:
 *   pnpm run pilates:photo public/my-photo.jpg   the photo given
 *   pnpm run pilates:photo                       the most recent photo put directly in public/ (not the app's own files)
 *
 * The crops keep the most interesting part of the photo (the person) on each format. JPEG, PNG, WebP and AVIF are read;
 * an iPhone HEIC photo is exported as JPEG first. The original photo is left where it is: delete it from public/
 * afterwards (or move it to docs/images/), every file of public/ is published with the site.
 */
import fs from "fs";
import path from "path";

import sharp from "sharp";

const PUBLIC = path.join(process.cwd(), "public");
const PHOTO = /\.(jpe?g|png|webp|avif|heic|heif)$/i;
// The app's own files at the root of public/, never taken for the new photo
const APP_FILES = /^(logo|favicon|apple-touch-icon|android-chrome-.*|sahafit-.*)\.(png|ico|jpe?g|webp)$/i;

const TARGETS = [
  { file: "images/pilates/cover.webp", width: 1280, height: 720 },
  { file: "images/home/pilates.webp", width: 640, height: 800 },
];

function newestPhotoInPublic() {
  const photos = fs
    .readdirSync(PUBLIC, { withFileTypes: true })
    .filter((entry) => entry.isFile() && PHOTO.test(entry.name) && !APP_FILES.test(entry.name))
    .map((entry) => path.join(PUBLIC, entry.name))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
  return photos[0];
}

const source = process.argv[2] ? path.resolve(process.argv[2]) : newestPhotoInPublic();
if (!source || !fs.existsSync(source)) {
  console.error(
    process.argv[2]
      ? `Photo not found: ${process.argv[2]}`
      : "No photo directly in public/. Put it there (e.g. public/pilates-photo.jpg) or give its path: pnpm run pilates:photo <file>",
  );
  process.exit(1);
}

const meta = await sharp(source).metadata();
// The size once turned the way the phone recorded it
const { width: sourceWidth, height: sourceHeight } = meta.autoOrient ?? meta;
console.log(`Photo: ${path.relative(process.cwd(), source)} (${sourceWidth}×${sourceHeight})`);

for (const target of TARGETS) {
  // Never enlarged: a smaller photo gives a smaller picture of the same shape (the app scales it to fit)
  const scale = Math.min(1, sourceWidth / target.width, sourceHeight / target.height);
  const width = Math.round(target.width * scale);
  const height = Math.round(target.height * scale);
  const file = target.file;
  const output = path.join(PUBLIC, file);
  await sharp(source)
    .rotate() // the orientation the phone recorded
    .resize(width, height, { fit: "cover", position: sharp.strategy.attention })
    .webp({ quality: 82 })
    .toFile(`${output}.tmp`);
  fs.renameSync(`${output}.tmp`, output);
  console.log(`  ${file}  ${width}×${height}  ${Math.round(fs.statSync(output).size / 1024)} KB`);
}
console.log("Done. Check the pictures, delete the original photo from public/, then commit and push.");
