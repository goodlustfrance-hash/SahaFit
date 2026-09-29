import { ProfilePageClient } from "./profile-page-client";

import { CoachToolsCard } from "@/features/coach/ui/coach-tools-card";
import { SubscriptionCard } from "@/features/billing/ui/subscription-card";
import { DeleteAccountCard } from "@/features/account/ui/delete-account-card";


// The coach area needs a direct session + database read, so it is fetched here (Server Component)
// and passed down as an already-rendered element to the client page that holds the interactive parts.
export default function ProfilePage() {
  return <ProfilePageClient coachTools={<CoachToolsCard />} deleteAccount={<DeleteAccountCard />} subscription={<SubscriptionCard />} />;
}
