// Fills mobile/www, the local files of the app (capacitor.config.ts "webDir"): the app itself opens saha-fit.com, so
// only the page shown when the very first load fails (server.errorPath) and a fallback index are needed.
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const www = join(root, "mobile", "www");
mkdirSync(www, { recursive: true });
copyFileSync(join(root, "public", "offline.html"), join(www, "offline.html"));
copyFileSync(join(root, "public", "android-chrome-192x192.png"), join(www, "android-chrome-192x192.png"));
// Never shown while server.url is set; kept because Capacitor expects an index page
writeFileSync(
  join(www, "index.html"),
  '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=https://saha-fit.com/">' +
    "<title>SahaFit</title></head><body></body></html>\n",
);
console.log("mobile/www ready");
