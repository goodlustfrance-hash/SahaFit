"use client";

import { useEffect, useState } from "react";
import { useI18n } from "locales/client";

import { useSession } from "@/features/auth/lib/auth-client";

/**
 * "Hello, Sam !" (French) or "Good morning, Sam!" by the time of day of the visitor's device. The server does not know
 * that time, nor the session: the first render (server and hydration) shows the neutral welcome, the greeting follows
 * once mounted.
 */
export function HomeGreeting() {
  const t = useI18n();
  const session = useSession();
  const [hour, setHour] = useState<number | null>(null);
  useEffect(() => setHour(new Date().getHours()), []);

  if (hour === null) return <>{t("home.welcome")}</>;
  const greeting = hour < 12 ? t("home.greeting_morning") : hour < 18 ? t("home.greeting_afternoon") : t("home.greeting_evening");
  const name = session.data?.user?.name?.trim().split(/\s+/)[0];
  return <>{name ? t("home.greeting_name", { greeting, name }) : t("home.greeting_guest", { greeting })}</>;
}
