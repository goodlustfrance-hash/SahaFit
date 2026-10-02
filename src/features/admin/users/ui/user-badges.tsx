import { COACH_GRANT_LABELS, isBanActive, premiumStatus, signupMethods } from "../model/user-admin";

import type { AccountType } from "@/features/fitness-profile/model/fitness-profile.schema";
import type { CoachPlanKey } from "@/features/billing/model/plans";

import { cn } from "@/shared/lib/utils";

const dateFormat = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Paris" });

export const formatAdminDate = (date: Date) => dateFormat.format(date);

function Badge({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold leading-5", className)}>{children}</span>;
}

interface UserBadgesProps {
  user: {
    role: string | null;
    accountType: AccountType;
    isPremium: boolean | null;
    premiumUntil: Date | null;
    banned: boolean | null;
    banExpires: Date | null;
    emailVerified: boolean;
    providers: string[];
    /** Coach plan offered by the admin (the account page reads it, not the list) */
    coachGrant?: CoachPlanKey | null;
  };
  now: Date;
}

/** Role, account type, premium access or coach plan offered, ban and sign-up method of an account, as small chips. */
export function UserBadges({ user, now }: UserBadgesProps) {
  const premium = premiumStatus(user, now);
  return (
    <span className="flex flex-wrap gap-1">
      {user.role === "admin" && <Badge className="bg-purple-600 text-white">Admin</Badge>}
      {user.accountType === "coach" && <Badge className="bg-sky-600 text-white">Coach</Badge>}
      {user.coachGrant && <Badge className="bg-amber-500 text-amber-950">{COACH_GRANT_LABELS[user.coachGrant]} offert</Badge>}
      {premium.kind === "lifetime" && <Badge className="bg-amber-400 text-amber-950">Premium à vie</Badge>}
      {premium.kind === "until" && <Badge className="bg-amber-200 text-amber-900">Premium → {formatAdminDate(premium.until)}</Badge>}
      {premium.kind === "expired" && <Badge className="bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300">Premium expiré</Badge>}
      {isBanActive(user, now) && (
        <Badge className="bg-red-600 text-white">{user.banExpires ? `Banni → ${formatAdminDate(user.banExpires)}` : "Banni"}</Badge>
      )}
      {!user.emailVerified && <Badge className="bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-200">Non confirmé</Badge>}
      {signupMethods(user.providers).map((method) => (
        <Badge className="bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300" key={method}>
          {method}
        </Badge>
      ))}
    </span>
  );
}

export function UserAvatar({ name, image, className }: { name: string; image: string | null; className?: string }) {
  const initials = name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return image ? (
    // Plain img: Google avatars and data URLs, small and already sized
    <img alt="" className={cn("h-11 w-11 flex-none rounded-full object-cover", className)} referrerPolicy="no-referrer" src={image} />
  ) : (
    <span
      aria-hidden
      className={cn(
        "flex h-11 w-11 flex-none items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-sm font-black text-white",
        className,
      )}
    >
      {initials || "?"}
    </span>
  );
}
