import { ProfilePageClient } from "./profile-page-client";

import { CoachToolsCard } from "@/features/coach/ui/coach-tools-card";
import { BlockedCoachesCard } from "@/features/coach/ui/blocked-coaches-card";
import { SubscriptionCard } from "@/features/billing/ui/subscription-card";
import { AppLegalLinks } from "@/features/app-home/ui/app-legal-links";
import { AiUsageCard } from "@/features/ai-credits/ui/ai-usage-card";
import { NewsEmailCard } from "@/features/account/ui/news-email-card";
import { DeleteAccountCard } from "@/features/account/ui/delete-account-card";
import { serverAuth } from "@/entities/user/model/get-server-session-user";

// The coach area needs a direct session + database read, so it is fetched here (Server Component)
// and passed down as an already-rendered element to the client page that holds the interactive parts.
// The signed-in member is read here too, so the server HTML and the first render in the browser show the same page.
export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ credits?: string; session_id?: string }> }) {
  const [user, query] = await Promise.all([serverAuth(), searchParams]);
  // Back from the Stripe page of an AI credits pack
  const checkoutSessionId = query.credits === "success" && typeof query.session_id === "string" ? query.session_id : null;
  return (
    <ProfilePageClient
      aiUsage={<AiUsageCard checkoutSessionId={checkoutSessionId} />}
      blockedCoaches={<BlockedCoachesCard />}
      coachTools={<CoachToolsCard />}
      deleteAccount={<DeleteAccountCard />}
      legalLinks={<AppLegalLinks />}
      newsEmail={<NewsEmailCard />}
      serverUser={user ? { name: user.name } : null}
      subscription={<SubscriptionCard />}
    />
  );
}
