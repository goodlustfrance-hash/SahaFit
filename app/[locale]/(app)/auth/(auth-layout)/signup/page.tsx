import { getI18n } from "locales/server";

import type { Metadata } from "next";

import { pageMetadata } from "@/shared/lib/page-metadata";
import { linkSource } from "@/features/usage/model/visit-source";
import { SignUpForm } from "@/features/auth/signup/ui/signup-form";
import { MembersOnlyNotice } from "@/features/access/ui/members-only-notice";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getI18n();
  // A form, not content: kept out of search results (robots.txt lets engines read this)
  return {
    ...pageMetadata({ locale, path: "/auth/signup", title: t("register_title"), description: t("register_description") }),
    robots: { index: false, follow: true },
  };
}

interface SignUpSearchParams {
  from?: string | string[];
  ref?: string | string[];
  utm_source?: string | string[];
}

/** The source of the link the visitor came with (?ref= carried by the presentation page, or ?utm_source=), normalised. */
function sourceOf(query: SignUpSearchParams): string | undefined {
  const params = new URLSearchParams();
  if (typeof query.ref === "string") params.set("ref", query.ref);
  if (typeof query.utm_source === "string") params.set("utm_source", query.utm_source);
  return linkSource(params.toString()) ?? undefined;
}

export default async function AuthSignUpPage({ searchParams }: { searchParams: Promise<SignUpSearchParams> }) {
  const t = await getI18n();
  const query = await searchParams;
  const { from } = query;

  return (
    <div className="container mx-auto max-w-lg px-4 py-8">
      <MembersOnlyNotice from={from} />
      <div className="mb-8 space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">{t("register_title")}</h1>
        <p className="text-muted-foreground">{t("register_description")}</p>
      </div>

      <SignUpForm source={sourceOf(query)} />
    </div>
  );
}