import { headers } from "next/headers";
import { getI18n } from "locales/server";

import type { Metadata } from "next";

import { storeAppFromUserAgent } from "@/shared/lib/native/store-app";
import { SiteConfig } from "@/shared/config/site-config";
import { Typography } from "@/components/ui/typography";

type PageProps = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getI18n();
  return { title: t("account.deletion_page.title"), description: t("account.deletion_page.intro") };
}

/**
 * How to delete a SahaFit account, open to everyone: the address given to Google Play ("Delete account URL") and the
 * App Store. The deletion itself is on the profile page (app and website), or by e-mail without access to the account.
 * The privacy policy links here, so the store app shows it too: there it names only its own store (App Store
 * guideline 2.3.10) and not the website's payment (3.1.1).
 */
export default async function DeleteAccountPage({ params }: PageProps) {
  await params;
  const [t, requestHeaders] = await Promise.all([getI18n(), headers()]);
  const app = storeAppFromUserAgent(requestHeaders.get("user-agent"));
  const email = SiteConfig.email.contact;
  const kept =
    app === "ios"
      ? t("account.deletion_page.kept_ios")
      : app === "android"
        ? t("account.deletion_page.kept_android")
        : t("account.deletion_page.kept");
  const subscription =
    app === "ios"
      ? t("account.deletion_page.subscription_ios")
      : app === "android"
        ? t("account.deletion_page.subscription_android")
        : t("account.deletion_page.subscription");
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
