import path from "path";
import fs from "fs";

/** The pages of every language: app/[locale]/... */
const LOCALE_ROOT = path.join(process.cwd(), "app", "[locale]");

const isRouteGroup = (name: string) => /^\(.+\)$/.test(name);

function subdirectories(dir: string): string[] {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
}

/** The folders of `dir` that serve the URL segment `segment`, route groups ("(app)") crossed. */
function segmentFolders(dir: string, segment: string): string[] {
  return subdirectories(dir).flatMap((name) => {
    if (name === segment) return [path.join(dir, name)];
    return isRouteGroup(name) ? segmentFolders(path.join(dir, name), segment) : [];
  });
}

/** A page.tsx in `dir`, or in one of its route groups (the home page is app/[locale]/(app)/page.tsx). */
function hasPage(dir: string): boolean {
  if (fs.existsSync(path.join(dir, "page.tsx"))) return true;
  return subdirectories(dir).some((name) => isRouteGroup(name) && hasPage(path.join(dir, name)));
}

/**
 * Whether a static page of the site answers `pagePath` (without the locale, e.g. "/tools/bmi-calculator"), read from the
 * folders of app/[locale]. Dynamic segments ("[slug]") do not count: they would accept any address.
 */
export function staticPageExists(pagePath: string): boolean {
  const segments = pagePath.split("/").filter(Boolean);
  const folders = segments.reduce((dirs, segment) => dirs.flatMap((dir) => segmentFolders(dir, segment)), [LOCALE_ROOT]);
  return folders.some(hasPage);
}
