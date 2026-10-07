/**
 * Proposes YouTube videos for the exercises that have none yet, using the official YouTube Data API v3.
 *
 * The script NEVER puts a video in the app by itself: a title match is not enough (it once picked a tyre repair
 * video for "hip escape" and a Minecraft tutorial for the "1-2" combination). It writes up to 5 candidates per
 * exercise to data/free-exercise-db/videos-candidates.json; someone must watch or review them, then:
 *   - copy the chosen id into videos.json ({ "<exerciseId>": "<videoId>" }),
 *   - add the refused ids to videos-rejected.json ({ "<videoId>": "<exerciseId>: reason" }),
 *   - run `pnpm run videos:sync` to update the database (and `pnpm run videos:check` from time to time).
 *
 * Usage:
 *   1. Create an API key: https://console.cloud.google.com/apis/library/youtube.googleapis.com
 *   2. Put YOUTUBE_API_KEY in .env.local, then: pnpm run videos:find
 *
 * Order: SahaFit drills first (the Pilates moves, then HIIT and combat), then the exercises used by the program
 * generator, then the rest of the library.
 * Exercises for which YouTube returns nothing usable go to videos-skipped.json; delete it to retry them.
 *
 * Second pass in English: an exercise in videos-skipped.json (nothing found in French, or no French candidate kept
 * at review) is searched once more with its English name, after every exercise has had its French search. Its
 * candidates are marked "language": "en" (the player shows subtitles in the user's language). When nothing comes
 * out of it either, or its candidates are refused at review, its skip reason ends with "(en)" and it is not searched
 * again.
 *
 * Quota: one search costs 100 units and the free quota is 10 000 units per day, so about 95 exercises
 * are searched per run. The script stops cleanly when the quota is reached (it resets at 09:00 Paris time).
 */
import path from "path";
import fs from "fs";

import { allExerciseRefs } from "../src/features/program-generator/model/generator-templates";
import { ALL_DRILLS } from "./technique-drills";
import { PILATES_DRILLS } from "./pilates-drills";
import { HIIT_DRILLS } from "./hiit-drills";

// Load environment files like Next.js does (.env.local first, then .env). Variables already set are kept.
for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(path.join(process.cwd(), file))) process.loadEnvFile(path.join(process.cwd(), file));
}

const DIR = path.join(process.cwd(), "data", "free-exercise-db");
const VIDEOS_PATH = path.join(DIR, "videos.json");
const CANDIDATES_PATH = path.join(DIR, "videos-candidates.json");
const SKIPPED_PATH = path.join(DIR, "videos-skipped.json");
// Video ids refused during review, keyed by id: never proposed again
const REJECTED_PATH = path.join(DIR, "videos-rejected.json");
const MAX_PER_RUN = Number(process.env.MAX_SEARCHES ?? 95);

interface Target {
  id: string;
  name: string;
  query: string;
  /** Search in English, for the second pass */
  queryEn: string;
}

interface SearchItem {
  id: { videoId: string };
  snippet: { title: string; channelTitle: string };
}

export interface Candidate {
  videoId: string;
  title: string;
  channel: string;
}

// Full workouts, vlogs and opinion pieces are not demonstrations of one exercise
const NOT_A_DEMO = /(\d+ ?min\b|minutes|s[ée]ance|programme|routine|challenge|full body|workout|vlog|comment j'ai)/i;

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
// The part in brackets is an explanation, not the movement: "Jab (direct du bras avant)" -> "Jab"
const shortName = (name: string) => normalize(name.replace(/\s*\([^)]*\)/g, "").split(":")[0]);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const readJson = <T>(file: string, fallback: T): T => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback);
const writeJson = (file: string, value: unknown) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n");

async function main() {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) {
    console.error("Missing YOUTUBE_API_KEY environment variable.");
    process.exit(1);
  }

  const translations = JSON.parse(fs.readFileSync(path.join(DIR, "translations-fr.json"), "utf8")) as Array<{
    id: string;
    name_fr: string;
  }>;
  const englishNames = new Map(
    (JSON.parse(fs.readFileSync(path.join(DIR, "exercises.json"), "utf8")) as Array<{ id: string; name: string }>).map((e) => [e.id, e.name]),
  );
  const programRefs = new Set(allExerciseRefs());
  const targets: Target[] = [
    // The Pilates moves first, with "pilates" in the search, since their names alone mean something else on YouTube
    // (the swan, the saw, the seal, the hundred)
    ...PILATES_DRILLS.map((d) => {
      const nameEn = d.nameEn.replace(/\s*\([^)]*\)/g, "");
      return {
        id: d.slug,
        name: d.name,
        query: `pilates ${nameEn} ${shortName(d.name)} tutoriel`,
        queryEn: `pilates ${nameEn} tutorial how to`,
      };
    }),
    // English and French names together keep the search in the right sport ("cross" alone means many things)
    ...[...HIIT_DRILLS, ...ALL_DRILLS].map((d) => ({
      id: d.slug,
      name: d.name,
      query: `${d.nameEn} ${shortName(d.name)} tutoriel`,
      queryEn: `${d.nameEn} tutorial how to`,
    })),
    ...[...translations]
      .sort((a, b) => Number(programRefs.has(b.id)) - Number(programRefs.has(a.id)))
      .map((t) => ({
        id: t.id,
        name: t.name_fr,
        query: `${t.name_fr} exercice musculation exécution`,
        queryEn: `${englishNames.get(t.id) ?? t.name_fr} exercise how to`,
      })),
  ];

  const videos = readJson<Record<string, string>>(VIDEOS_PATH, {});
  const candidates = readJson<Record<string, { name: string; language?: "en"; candidates: Candidate[] }>>(CANDIDATES_PATH, {});
  const skipped = readJson<Record<string, string>>(SKIPPED_PATH, {});
  const refused = new Set([...Object.values(videos), ...Object.keys(readJson<Record<string, string>>(REJECTED_PATH, {}))]);
  // Once per exercise: the Pilates moves are also in ALL_DRILLS, the first search (with "pilates") is the one kept
  const open = targets.filter(
    (t, index) => !videos[t.id] && !candidates[t.id] && targets.findIndex((other) => other.id === t.id) === index,
  );
  // Every exercise gets its French search first, then the skipped ones get one search in English
  const todo = [
    ...open.filter((t) => !skipped[t.id]).map((t) => ({ ...t, english: false })),
    ...open.filter((t) => skipped[t.id] && !skipped[t.id].endsWith("(en)")).map((t) => ({ ...t, english: true })),
  ];
  const [withVideo, waiting, skippedCount] = [videos, candidates, skipped].map((file) => Object.keys(file).length);
  const englishCount = todo.filter((t) => t.english).length;
  console.log(`${withVideo} with a video, ${waiting} awaiting review, ${skippedCount} skipped.`);
  console.log(`${todo.length - englishCount} remaining in French, then ${englishCount} to retry in English.`);

  let searches = 0;
  for (const t of todo) {
    if (searches >= MAX_PER_RUN) break;

    const params = new URLSearchParams({
      part: "snippet",
      type: "video",
      maxResults: "10",
      videoEmbeddable: "true",
      safeSearch: "strict",
      relevanceLanguage: t.english ? "en" : "fr",
      // France in both passes: the video must be playable there
      regionCode: "FR",
      q: t.english ? t.queryEn : t.query,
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
      console.error(`Search failed for "${t.name}": ${response.status}`);
      continue;
    }

    const json = (await response.json()) as { items?: SearchItem[] };
    const found = (json.items ?? [])
      .filter((item) => !refused.has(item.id.videoId) && !NOT_A_DEMO.test(item.snippet.title))
      .slice(0, 5)
      .map((item) => ({ videoId: item.id.videoId, title: item.snippet.title, channel: item.snippet.channelTitle }));

    if (found.length > 0) {
      candidates[t.id] = t.english ? { name: t.name, language: "en", candidates: found } : { name: t.name, candidates: found };
      writeJson(CANDIDATES_PATH, candidates);
      if (t.english) {
        delete skipped[t.id];
        writeJson(SKIPPED_PATH, skipped);
      }
      console.log(`TO REVIEW  ${t.name}${t.english ? " (en)" : ""}: ${found.length} candidates`);
    } else {
      skipped[t.id] = t.english ? "no usable video found (en)" : "no usable video found";
      writeJson(SKIPPED_PATH, skipped);
      console.log(`SKIP       ${t.name}${t.english ? " (en)" : ""}`);
    }
  }

  console.log(`Done. ${searches} searches; ${Object.keys(candidates).length} exercises have candidates waiting in videos-candidates.json.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
