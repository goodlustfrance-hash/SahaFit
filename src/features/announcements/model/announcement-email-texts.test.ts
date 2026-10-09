import { describe, expect, it } from "vitest";
import { locales } from "locales/types";
import { render } from "@react-email/components";
import { AnnouncementEmail } from "@emails/AnnouncementEmail";

import {
  absoluteAnnouncementLink,
  ANNOUNCEMENT_EMAIL_TEXTS,
  announcementEmailPlainText,
  announcementEmailSubject,
  announcementEmailTexts,
  formatEventDate,
} from "./announcement-email-texts";

describe("announcement e-mail texts", () => {
  it("has every text in the 7 languages, without em dashes", () => {
    const keys = Object.keys(ANNOUNCEMENT_EMAIL_TEXTS.fr).sort();
    expect(Object.keys(ANNOUNCEMENT_EMAIL_TEXTS).sort()).toEqual([...locales].sort());
    for (const locale of locales) {
      const texts = ANNOUNCEMENT_EMAIL_TEXTS[locale];
      expect(Object.keys(texts).sort()).toEqual(keys);
      for (const value of Object.values(texts)) {
        expect(value.trim()).not.toBe("");
        expect(value).not.toContain("—");
      }
    }
    expect(announcementEmailTexts("xx")).toBe(ANNOUNCEMENT_EMAIL_TEXTS.fr);
  });

  it("names the kind in the subject, with each language's colon", () => {
    expect(announcementEmailSubject("fr", "feature", "Le Chef IA")).toBe("Nouveauté : Le Chef IA");
    expect(announcementEmailSubject("en", "event", "Open day")).toBe("Event: Open day");
    expect(announcementEmailSubject("zh-CN", "news", "新闻")).toBe("资讯：新闻");
  });

  it("gives the event's date at Paris time with the zone", () => {
    const date = new Date("2026-11-02T18:30:00Z");
    expect(formatEventDate("fr", date)).toMatch(/lundi 2 novembre 2026.*19:30.*\(UTC\+1\)/);
    expect(formatEventDate("en", date)).toContain("7:30");
  });

  it("makes a page of the site a full address in the member's language", () => {
    expect(absoluteAnnouncementLink("/pilates", "https://saha-fit.com/", "en")).toBe("https://saha-fit.com/en/pilates");
    expect(absoluteAnnouncementLink("/pilates", "https://saha-fit.com", null)).toBe("https://saha-fit.com/fr/pilates");
    // A page given with its language keeps it
    expect(absoluteAnnouncementLink("/fr/pilates", "https://saha-fit.com/", "ar")).toBe("https://saha-fit.com/fr/pilates");
    expect(absoluteAnnouncementLink("https://x.test/a", "https://saha-fit.com", "en")).toBe("https://x.test/a");
    expect(absoluteAnnouncementLink(null, "https://saha-fit.com", "en")).toBeNull();
  });

  it("writes the text part with the event, the link and the unsubscribe link", () => {
    const text = announcementEmailPlainText({
      locale: "fr",
      title: "Journée portes ouvertes",
      body: "Viens tester.",
      kind: "event",
      eventAt: new Date("2026-11-02T18:30:00Z"),
      eventPlace: "Salle Atlas",
      linkUrl: "https://saha-fit.com/fr/decouvrir",
      unsubscribeUrl: "https://saha-fit.com/api/announcements/unsubscribe?token=t",
    });
    expect(text).toContain("Journée portes ouvertes\n\nViens tester.");
    expect(text).toContain("Où : Salle Atlas");
    expect(text).toContain("Voir l'événement : https://saha-fit.com/fr/decouvrir");
    expect(text).toContain("ouvre ce lien : https://saha-fit.com/api/announcements/unsubscribe?token=t");
  });
});

describe("AnnouncementEmail", () => {
  const props = {
    kind: "feature" as const,
    title: "وصل الشيف الذكي",
    body: "الفقرة الأولى\nسطر ثان\n\nالفقرة الثانية",
    textLang: "ar",
    imageUrl: "https://cdn.example.com/chef.png",
    linkUrl: "https://saha-fit.com/ar/tools",
    eventAt: null,
    eventPlace: null,
    unsubscribeUrl: "https://saha-fit.com/api/announcements/unsubscribe?token=abc",
  };

  it("renders the announcement in the member's language with the unsubscribe link", async () => {
    const html = await render(AnnouncementEmail({ ...props, locale: "ar" }));
    expect(html).toMatch(/dir="rtl"/);
    expect(html).toContain("وصل الشيف الذكي");
    expect(html).toContain("سطر ثان");
    expect(html).toContain("https://cdn.example.com/chef.png");
    expect(html).toContain("https://saha-fit.com/ar/tools");
    expect(html).toContain("https://saha-fit.com/api/announcements/unsubscribe?token=abc");
    expect(html).toContain(ANNOUNCEMENT_EMAIL_TEXTS.ar.unsubscribe);
  });

  it("shows an event's date and place, and no link block without a link", async () => {
    const html = await render(
      AnnouncementEmail({
        ...props,
        locale: "fr",
        kind: "event",
        title: "Portes ouvertes",
        body: "Viens tester.",
        textLang: "fr",
        imageUrl: null,
        linkUrl: null,
        eventAt: new Date("2026-11-02T18:30:00Z"),
        eventPlace: "Salle Atlas",
      }),
    );
    expect(html).toContain("Salle Atlas");
    expect(html).toContain("novembre");
    expect(html).not.toContain(ANNOUNCEMENT_EMAIL_TEXTS.fr.fallback);
  });
});
