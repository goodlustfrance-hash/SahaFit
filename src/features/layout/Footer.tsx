import { Mail } from "lucide-react";
import { getI18n } from "locales/server";
import { TFunction } from "locales/client";

import { cn } from "@/shared/lib/utils";
import { paths } from "@/shared/constants/paths";
import { SiteConfig } from "@/shared/config/site-config";
import { WorkoutSessionTimer } from "@/features/workout-session/ui/workout-session-timer";
import UserLeaderboardPosition from "@/features/leaderboard/ui/user-leaderboard-position";
import { Link } from "@/components/ui/link";

const SOCIAL_LINKS = [
  {
    href: `mailto:${SiteConfig.email.contact}`,
    icon: Mail,
    label: "Email",
  },
];

const NAVIGATION = (t: TFunction) => [
  { name: t("commons.about"), href: "/about" },
  { name: t("commons.privacy"), href: paths.privacy, hideOnMobile: true },
];

export const Footer = async () => {
  const t = await getI18n();
  return (
    <footer className="relative border-t border-base-300 dark:border-gray-800 bg-base-100 dark:bg-black px-2 sm:px-6 py-2 rounded-b-lg">
      <WorkoutSessionTimer />
      <UserLeaderboardPosition />
      <div className="flex sm:flex-row justify-between items-center gap-4">
        {/* Social Icons */}
        <div className="flex gap-0 sm:gap-2">
          {SOCIAL_LINKS.map(({ href, icon: Icon, label }) => (
            <a
              aria-label={label}
              className="btn btn-ghost btn-sm btn-circle text-gray-700 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-gray-800"
              href={href}
              key={label}
              rel="noopener noreferrer"
              target="_blank"
            >
              <Icon className="h-5 w-5" />
            </a>
          ))}
        </div>

        {/* Navigation Links */}
        <div className="flex sm:flex-row gap-1 sm:gap-3 text-center text-gray-700 dark:text-gray-300">
          {NAVIGATION(t).map(({ name, href, hideOnMobile }) => (
            <Link
              className={cn(
                "hover:underline hover:text-amber-500 dark:hover:text-amber-400 text-xs sm:text-sm",
                hideOnMobile && "hidden sm:block",
              )}
              href={href}
              key={name}
              size="sm"
              variant="footer"
              {...(href.startsWith("http") && { target: "_blank", rel: "noopener noreferrer" })}
            >
              {name}
            </Link>
          ))}
        </div>
      </div>
      <p className="mt-1 pb-1 text-center text-[11px] text-gray-500 dark:text-gray-400 sm:text-xs">
        © {new Date().getFullYear()} {SiteConfig.company.name} by {SiteConfig.company.founder} · {SiteConfig.domain}
      </p>
    </footer>
  );
};
