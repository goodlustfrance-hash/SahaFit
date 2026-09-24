/**
 * Checks that every video of data/free-exercise-db/videos.json, and every follow-along routine of the /hiit/videos page
 * (src/features/hiit/model/video-routines.ts), can still be played in the app: the video exists, is public, can be embedded
 * and is not blocked in France.
 *
 * Usage: pnpm run videos:check
 * Cost: 1 unit of YouTube quota per 50 videos. Prints the broken ones; remove them from videos.json,
 * add them to videos-rejected.json, then run `pnpm run videos:sync`. A broken routine ("routine:" prefix) is removed from
 * video-routines.ts.
 */
import path from "path";
import fs from "fs";

import { VIDEO_ROUTINES } from "../src/features/hiit/model/video-routines";

// Load environment files like Next.js does (.env.local first, then .env). Variables already set are kept.
for (const file of [".env.local", ".env"]) {
  if (fs.existsSync(path.join(process.cwd(), file))) process.loadEnvFile(path.join(process.cwd(), file));
}

const VIDEOS_PATH = path.join(process.cwd(), "data", "free-exercise-db", "videos.json");

interface VideoItem {
  id: string;
  status: { privacyStatus: string; embeddable: boolean };
  contentDetails: { regionRestriction?: { allowed?: string[]; blocked?: string[] } };
}

async function main() {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) {
    console.error("Missing YOUTUBE_API_KEY environment variable.");
    process.exit(1);
  }

  const videos: Record<string, string> = JSON.parse(fs.readFileSync(VIDEOS_PATH, "utf8"));
  const routines = VIDEO_ROUTINES.map((routine): [string, string] => [`routine:${routine.category}`, routine.videoId]);
  const entries = [...Object.entries(videos), ...routines];
  const found = new Map<string, VideoItem>();
  for (let i = 0; i < entries.length; i += 50) {
    const ids = entries.slice(i, i + 50).map(([, videoId]) => videoId);
    const params = new URLSearchParams({ part: "status,contentDetails", id: ids.join(","), key });
    const response = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params}`);
    if (!response.ok) throw new Error(`YouTube answered ${response.status}: ${await response.text()}`);
    for (const item of ((await response.json()) as { items?: VideoItem[] }).items ?? []) found.set(item.id, item);
  }

  let broken = 0;
  for (const [exerciseId, videoId] of entries) {
    const item = found.get(videoId);
    const region = item?.contentDetails.regionRestriction;
    const problem = !item
      ? "deleted or private"
      : item.status.privacyStatus === "private"
        ? "private"
        : !item.status.embeddable
          ? "embedding disabled"
          : region?.blocked?.includes("FR") || (region?.allowed && !region.allowed.includes("FR"))
            ? "blocked in France"
            : null;
    if (problem) {
      broken++;
      console.log(`BROKEN  ${exerciseId} (${videoId}): ${problem}`);
    }
  }
  console.log(`${entries.length} videos checked, ${broken} broken.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
