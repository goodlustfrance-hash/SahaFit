import { getI18n } from "locales/server";

import type { Metadata } from "next";

import { pageMetadata } from "@/shared/lib/page-metadata";
import { CredentialsLoginForm } from "@/features/auth/signin/ui/CredentialsLoginForm";
import { MembersOnlyNotice } from "@/features/access/ui/members-only-notice";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getI18n();
  // A form, not content: kept out of search results (robots.txt lets engines read this)
  return {
    ...pageMetadata({ locale, path: "/auth/signin", title: t("site_pages.signin.title"), description: t("site_pages.signin.description") }),
    robots: { index: false, follow: true },
  };
}

export default async function AuthSignInPage({ searchParams }: { searchParams: Promise<{ from?: string | string[] }> }) {
  const { from } = await searchParams;
  // Side margins on a phone, like the sign-up page (the login modal has its own)
  return (
    <div className="px-4">
      <MembersOnlyNotice from={from} />
      <CredentialsLoginForm />
    </div>
  );
}
