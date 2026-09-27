import { redirect } from "next/navigation";

/** The leaderboard was removed: old links and bookmarks land on the home page. */
export default async function LeaderboardRedirect({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  redirect(`/${locale}`);
}
