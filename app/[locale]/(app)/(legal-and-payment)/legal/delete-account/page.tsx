import { headers } from "next/headers";
import { getI18n } from "locales/server";

import type { Metadata } from "next";

import { pageMetadata } from "@/shared/lib/page-metadata";
import { storeBillingPlatformFromUserAgent } from "@/shared/lib/native/store-app";
import { SiteConfig } from "@/shared/config/site-config";
import { Typography } from "@/components/ui/typography";

type PageProps = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  const t = await getI18n();
  // Its own canonical and alternates, like the other legal pages
  return pageMetadata({
    locale,
    path: "/legal/delete-account",
    title: t("account.deletion_page.title"),
    description: t("account.deletion_page.intro"),
  });
}

/**
 * How to delete a SahaFit account, open to everyone: the address given to the App Store. The deletion itself is on the
 * profile page (apps and website), or by e-mail without access to the account. The privacy policy links here, so the
 * iPhone app shows it too: there it names only the App Store (guideline 2.3.10) and not the website's payment (3.1.1).
 * The Android app pays with Stripe like the website, and reads the website's wording.
 */
export default async function DeleteAccountPage({ params }: PageProps) {
  await params;
  const [t, requestHeaders] = await Promise.all([getI18n(), headers()]);
  const iosApp = storeBillingPlatformFromUserAgent(requestHeaders.get("user-agent")) === "ios";
  const email = SiteConfig.email.contact;
  const kept = iosApp ? t("account.deletion_page.kept_ios") : t("account.deletion_page.kept");
  const subscription = iosApp ? t("account.deletion_page.subscription_ios") : t("account.deletion_page.subscription");
  const sections = [
    { title: t("account.deletion_page.deleted_title"), text: t("account.deletion_page.deleted") },
    { title: t("account.deletion_page.kept_title"), text: kept },
    { title: t("account.deletion_page.subscription_title"), text: subscription },
  ];

  return (
    <div className="bg-muted/50 py-12">
      <div className="container mx-auto max-w-3xl px-4">
        <header className="mb-8 text-center">
          <Typography className="mb-2 text-3xl md:text-4xl" variant="h1">
            {t("account.deletion_page.title")}
          </Typography>
          <p className="text-muted-foreground text-base md:text-lg">{t("account.deletion_page.intro")}</p>
        </header>

        <div className="space-y-6 text-base leading-relaxed">
          <section>
            <h2 className="mb-2 text-xl font-black">{t("account.deletion_page.steps_title")}</h2>
            <ol className="list-decimal space-y-1 ps-6">
              <li>{t("account.deletion_page.step_1")}</li>
              <li>{t("account.deletion_page.step_2")}</li>
              <li>{t("account.deletion_page.step_3")}</li>
            </ol>
          </section>
          <section>
            <h2 className="mb-2 text-xl font-black">{t("account.deletion_page.no_access_title")}</h2>
            <p>
              {t("account.deletion_page.no_access", {
                email: (
                  <a className="font-bold text-amber-700 underline dark:text-amber-300" href={`mailto:${email}`}>
                    {email}
                  </a>
                ),
              })}
            </p>
          </section>
          {sections.map((section) => (
            <section key={section.title}>
              <h2 className="mb-2 text-xl font-black">{section.title}</h2>
              <p>{section.text}</p>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
