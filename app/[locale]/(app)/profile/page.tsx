import { ProfilePageClient } from "./profile-page-client";

import { CoachToolsCard } from "@/features/coach/ui/coach-tools-card";
import { BlockedCoachesCard } from "@/features/coach/ui/blocked-coaches-card";
import { SubscriptionCard } from "@/features/billing/ui/subscription-card";
import { AiUsageCard } from "@/features/ai-credits/ui/ai-usage-card";
import { DeleteAccountCard } from "@/features/account/ui/delete-account-card";
import { serverAuth } from "@/entities/user/model/get-server-session-user";


// The coach area needs a direct session + database read, so it is fetched here (Server Component)
// and passed down as an already-rendered element to the client page that holds the interactive parts.
// The signed-in member is read here too, so the server HTML and the first render in the browser show the same page.
export default async function ProfilePage() {
  const user = await serverAuth();
  return (
    <ProfilePageClient
      aiUsage={<AiUsageCard />}
      blockedCoaches={<BlockedCoachesCard />}
      coachTools={<CoachToolsCard />}
      deleteAccount={<DeleteAccountCard />}
      serverUser={user ? { name: user.name } : null}
      subscription={<SubscriptionCard />}
    />
  );
}
