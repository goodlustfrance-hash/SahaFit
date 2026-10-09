import { Button, Heading, Hr, Img, Link, Section, Text } from "@react-email/components";

import { BaseEmailLayout } from "./utils/BaseEmailLayout";

import type { AnnouncementKind } from "@prisma/client";

import { SiteConfig } from "@/shared/config/site-config";
import { announcementEmailTexts, formatEventDate } from "@/features/announcements/model/announcement-email-texts";
import { announcementKindLabel } from "@/features/announcements/model/announcement";

export interface AnnouncementEmailProps {
  /** The member's language: the texts around the announcement, the reading direction */
  locale: string | null;
  kind: AnnouncementKind;
  title: string;
  /** Plain text: a blank line between paragraphs, single line breaks kept */
  body: string;
  /** The language of title and body (French when the member's language has no translation) */
  textLang: string;
  imageUrl: string | null;
  /** Absolute address (a page of the site is made absolute by the sender) */
  linkUrl: string | null;
  eventAt: Date | null;
  eventPlace: string | null;
  unsubscribeUrl: string;
}

/**
 * An announcement of the SahaFit team (Admin → Annonces) sent to a member who chose to get the news by e-mail: the
 * kind, the title, the picture, the text, the event's date and place, the link, then why they get it and the
 * one-click unsubscribe link.
 */
export const AnnouncementEmail = ({
  locale,
  kind,
  title,
  body,
  textLang,
  imageUrl,
  linkUrl,
  eventAt,
  eventPlace,
  unsubscribeUrl,
}: AnnouncementEmailProps) => {
  const texts = announcementEmailTexts(locale);
  const paragraphs = body.split(/\n{2,}/).filter((paragraph) => paragraph.trim());
  const textDir = textLang === "ar" ? "rtl" : "ltr";
  return (
    <BaseEmailLayout locale={locale} previewText={`${title} · ${paragraphs[0]?.slice(0, 120) ?? ""}`}>
      <Text className="m-0 text-center text-xs font-bold uppercase" style={{ color: "#b45309", letterSpacing: 1 }}>
        {announcementKindLabel(locale, kind)}
      </Text>
      <Heading className="mb-6 mt-2 text-center text-2xl font-semibold text-gray-900" dir={textDir} lang={textLang}>
        {title}
      </Heading>

      {imageUrl && (
        <Section className="mb-6">
          <Img
            alt=""
            src={imageUrl}
            style={{ width: "100%", maxWidth: 496, height: "auto", borderRadius: 12, margin: "0 auto" }}
            width="496"
          />
        </Section>
      )}

      <Section dir={textDir} lang={textLang}>
        {paragraphs.map((paragraph, index) => (
          <Text className="text-text text-base leading-relaxed" key={index}>
            {paragraph.split("\n").map((line, lineIndex, lines) => (
              <span key={lineIndex}>
                {line}
                {lineIndex < lines.length - 1 && <br />}
              </span>
            ))}
          </Text>
        ))}
      </Section>

      {kind === "event" && (eventAt || eventPlace) && (
        <Section className="my-6 rounded-2xl" style={{ backgroundColor: "#fffbeb", border: "1px solid #fde68a", padding: "12px 16px" }}>
          {eventAt && (
            <Text className="m-0 text-base text-gray-900">
              <strong>{texts.when}</strong> {formatEventDate(locale, eventAt)}
            </Text>
          )}
          {eventPlace && (
            <Text className="m-0 mt-1 text-base text-gray-900">
              <strong>{texts.where}</strong> {eventPlace}
            </Text>
          )}
        </Section>
      )}

      {linkUrl && (
        <>
          <Section className="my-8 text-center">
            <Button
              className="inline-block rounded-md px-6 py-3 text-center text-sm font-bold no-underline"
              href={linkUrl}
              style={{ backgroundColor: SiteConfig.brand.primary, color: "#451a03" }}
            >
              {kind === "event" ? texts.eventLink : texts.link}
            </Button>
          </Section>
          <Section>
            <Text className="text-lightText text-sm leading-normal">{texts.fallback}</Text>
            <Link className="block break-all text-sm" href={linkUrl} style={{ color: SiteConfig.brand.primary }}>
              {linkUrl}
            </Link>
          </Section>
        </>
      )}

      <Hr className="my-6 border-t" />
      <Section>
        <Text className="text-lightText m-0 text-xs leading-normal">{texts.reason}</Text>
        <Link className="text-xs" href={unsubscribeUrl} style={{ color: SiteConfig.brand.primary }}>
          {texts.unsubscribe}
        </Link>
      </Section>
    </BaseEmailLayout>
  );
};
