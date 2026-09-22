/**
 * Finds a French, embeddable YouTube video for every exercise that has none yet,
 * using the official YouTube Data API v3, and stores the result in data/free-exercise-db/videos.json.
 *
 * Usage:
 *   1. Create an API key: https://console.cloud.google.com/apis/library/youtube.googleapis.com
 *   2. YOUTUBE_API_KEY=xxxx pnpm run videos:find
 *   3. Review data/free-exercise-db/videos.json, then run: pnpm run import:exercise-db (open dataset)
 *      and pnpm run seed:programs (SahaFit drills)
 *
 * A video is only accepted when its title really names the exercise (see isRelevant below) and when it is not
 * already used by another exercise. Exercises without a good match are written to videos-skipped.json so that
 * they do not burn quota again; delete that file to retry them.
 *
 * Quota: one search costs 100 units and the free quota is 10 000 units per day,
 * so about 100 exercises are processed per day. The script stops cleanly when the quota is reached;
 * run it again the next day, it resumes where it stopped.
 */
import path from "path";
import fs from "fs";

import { ALL_DRILLS } from "./technique-drills";

// Load environment files like Next.js does (.env.local first, then .env). Variables already set are kept.
for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(path.join(process.cwd(), file))) process.loadEnvFile(path.join(process.cwd(), file));
}

const DIR = path.join(process.cwd(), "data", "free-exercise-db");
const VIDEOS_PATH = path.join(DIR, "videos.json");
const SKIPPED_PATH = path.join(DIR, "videos-skipped.json");
// Video ids refused during manual review, keyed by id: never proposed again
const REJECTED_PATH = path.join(DIR, "videos-rejected.json");
const MAX_PER_RUN = Number(process.env.MAX_SEARCHES ?? 95);

interface Translation {
  id: string;
  name_fr: string;
}

interface SearchItem {
  id: { videoId: string };
  snippet: { title: string; channelTitle: string };
}

const STOP_WORDS = new Set([
  "a",
  "au",
  "aux",
  "de",
  "du",
  "des",
  "la",
  "le",
  "les",
  "en",
  "avec",
  "sur",
  "un",
  "une",
  "et",
  "pour",
  "par",
  "the",
  "d",
  "l",
]);
// Full workouts, vlogs and "mistakes" videos are not demonstrations of one exercise
const NOT_A_DEMO = /(\d+ ?min\b|minutes|s[ée]ance|programme|routine|challenge|erreurs|full body|workout|vlog|comment j'ai)/i;

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Significant words of an exercise name, reduced to a 5-letter stem so that plurals still match. */
// The part in brackets is an explanation, not the movement: "Jab (direct du bras avant)" -> "Jab"
const keywords = (name: string) =>
  normalize(name.replace(/\s*\([^)]*\)/g, "").split(":")[0])
    .split(" ")
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word))
    .map((word) => word.slice(0, 5));

function isRelevant(exerciseName: string, videoTitle: string): boolean {
  if (NOT_A_DEMO.test(videoTitle)) return false;
  const wanted = keywords(exerciseName);
  if (wanted.length === 0) return false;
  const title = normalize(videoTitle);
  const found = wanted.filter((stem) => title.includes(stem));
  // The first keyword is the movement itself (curl, squat, rowing...): it must be in the title
  if (!title.includes(wanted[0])) return false;
  return wanted.length <= 2 ? found.length === wanted.length : found.length >= Math.ceil(wanted.length * 0.6);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const readJson = <T>(file: string, fallback: T): T => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback);
const writeJson = (file: string, value: unknown) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n");

async function main() {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) {
    console.error("Missing YOUTUBE_API_KEY environment variable.");
    process.exit(1);
  }

  const translations: Translation[] = [
    // SahaFit drills first: they are the ones users see in every combat program
    ...ALL_DRILLS.map((d) => ({ id: d.slug, name_fr: d.name })),
    ...(JSON.parse(fs.readFileSync(path.join(DIR, "translations-fr.json"), "utf8")) as Translation[]),
  ];
  const videos = readJson<Record<string, string>>(VIDEOS_PATH, {});
  const skipped = readJson<Record<string, string>>(SKIPPED_PATH, {});
  const usedVideoIds = new Set([...Object.values(videos), ...Object.keys(readJson<Record<string, string>>(REJECTED_PATH, {}))]);
  const todo = translations.filter((t) => !videos[t.id] && !skipped[t.id]);
  console.log(`${Object.keys(videos).length} with a video, ${Object.keys(skipped).length} skipped, ${todo.length} remaining.`);

  let searches = 0;
  for (const t of todo) {
    if (searches >= MAX_PER_RUN) break;

    const params = new URLSearchParams({
      part: "snippet",
      type: "video",
      maxResults: "8",
      videoEmbeddable: "true",
      safeSearch: "strict",
      relevanceLanguage: "fr",
      regionCode: "FR",
      q: t.id.startsWith("sf-") ? `${keywords(t.name_fr).join(" ")} technique tutoriel` : `${t.name_fr} exercice musculation exécution`,
      key,
    });
    // Google throttles bursts (429): space the calls out and retry a few times with a growing pause
    let response = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`);
    // Google also answers 429 when the daily quota is gone: no point in retrying then
    if (response.status === 429 && (await response.clone().text()).includes("per day")) {
      console.log("Daily quota reached. Run the script again tomorrow (it resets around 09:00 Paris time).");
      break;
    }
    for (let attempt = 1; response.status === 429 && attempt <= 4; attempt++) {
      await sleep(attempt * 5000);
      response = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`);
    }
    searches++;
    await sleep(1500);

    if (response.status === 429) {
      console.log("Still rate limited by Google. Run the script again in a few minutes.");
      break;
    }
    if (response.status === 403) {
      console.log("Daily quota reached. Run the script again tomorrow.");
      break;
    }
    if (!response.ok) {
      console.error(`Search failed for "${t.name_fr}": ${response.status}`);
      continue;
    }

    const json = (await response.json()) as { items?: SearchItem[] };
    const match = (json.items ?? []).find((item) => !usedVideoIds.has(item.id.videoId) && isRelevant(t.name_fr, item.snippet.title));

    if (match) {
      videos[t.id] = match.id.videoId;
      usedVideoIds.add(match.id.videoId);
      writeJson(VIDEOS_PATH, videos);
      console.log(`OK    ${t.name_fr} -> ${match.snippet.title} (${match.snippet.channelTitle})`);
    } else {
      skipped[t.id] = "no relevant video found";
      writeJson(SKIPPED_PATH, skipped);
      console.log(`SKIP  ${t.name_fr}`);
    }
  }

  console.log(`Done. ${Object.keys(videos).length} exercises have a video, ${Object.keys(skipped).length} were skipped.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
