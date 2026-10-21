import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement, Fragment } from "react";
import { locales } from "locales/types";

import { getLocalizedMdx, readLocalizedMdxSource } from "./load-mdx";

// The real files of content/: every legal page is written in every language, none falls back to English
describe.each(["terms", "privacy-policy"])("content/%s", (slug) => {
  it.each(locales)("has its own %s file", async (locale) => {
    expect((await readLocalizedMdxSource(slug, locale)).locale).toBe(locale);
  });
});

describe("terms", () => {
  it.each(locales)("%s promises to review every report within 24 hours", async (locale) => {
    expect((await readLocalizedMdxSource("terms", locale)).source).toMatch(/\b24\b/);
  });

  it.each(locales)("%s has the same 16 articles, health and safety third, and names no court of its own", async (locale) => {
    const { source } = await readLocalizedMdxSource("terms", locale);
    expect(source.match(/^## /gm)).toHaveLength(16);
    // The Workout.cool template's Mulhouse courts are gone: a consumer keeps the courts of their place of residence
    expect(source).not.toMatch(/Mulhouse|Мюлуз|米卢斯/);
    // Contact first, in the article on disputes too
    expect(source.match(/mailto:contact@saha-fit\.com/g)?.length).toBeGreaterThanOrEqual(2);
    expect(source).toMatch(/\b21\b/);
  });

  it("renders the Arabic text itself, not the English one marked left to right", async () => {
    const html = renderToStaticMarkup(createElement(Fragment, null, await getLocalizedMdx("terms", "ar")));
    expect(html).toContain("<h1>شروط الاستخدام – SahaFit</h1>");
    expect(html).not.toContain("lang=\"en\"");
  });

  it("keeps each Latin postal address of the Arabic terms in one left-to-right piece, street number first", async () => {
    // Left bare in the rtl paragraph, the leading number would show after the postcode
    const html = renderToStaticMarkup(createElement(Fragment, null, await getLocalizedMdx("terms", "ar")));
    expect(html).toContain("في <bdi dir=\"ltr\">30 N Gould St, Ste R, Sheridan, WY 82801</bdi>،");
    expect(html).toContain("في <bdi dir=\"ltr\">440 N Barranca Ave #4133, Covina, CA 91723</bdi>،");
  });

  it("keeps the postal address of the Arabic privacy policy in one left-to-right piece", async () => {
    const html = renderToStaticMarkup(createElement(Fragment, null, await getLocalizedMdx("privacy-policy", "ar")));
    expect(html).toContain("العنوان: <bdi dir=\"ltr\">30 N Gould St, Ste R, Sheridan, WY 82801</bdi>،");
  });
});

/** Article `number` of a legal page: its "## " heading and text (what comes before the first heading is number 0). */
const article = (source: string, number: number) => source.split(/^(?=## )/m)[number] ?? "";

/** "Without notice", in the 7 languages of the terms. */
const WITHOUT_NOTICE = new RegExp(
  [
    "sans préavis",
    "without (prior )?notice",
    "sin (previo )?aviso",
    "sem aviso",
    "без (предварительного )?уведомления",
    "无需(事先)?通知",
    "دون إشعار",
  ].join("|"),
  "i",
);

/** Brazilian words of the first Portuguese privacy policy (Portugal: telemóvel, aplicações, subscrição, palavra-passe...). */
const BRAZILIAN_WORDS = [
  "você",
  "celular",
  "aplicativos?",
  "assinaturas?",
  "banco de dados",
  "senhas?",
  "login",
  "equipe",
  "contato",
  "tela",
  "cadastro",
  "geladeira",
  "câmera",
  "hospedagem",
];

describe("terms, changes and indemnity", () => {
  it.each(locales)("%s informs members of important changes before they apply, never without notice", async (locale) => {
    const changes = article((await readLocalizedMdxSource("terms", locale)).source, 10);
    expect(changes).not.toMatch(WITHOUT_NOTICE);
    expect(changes).toMatch(/avant|before|antelación|antecedência|до их вступления|生效前|قبل تطبيقها/);
  });

  it.each(locales)("%s limits the indemnity to the member's own breach and content, within the law applicable to consumers", async (locale) => {
    const indemnity = article((await readLocalizedMdxSource("terms", locale)).source, 13);
    expect(indemnity).toMatch(/consommateurs|consumers|consumidores|потребител|消费者|المستهلكين/);
    // No more "activity on the account, even if unauthorized"
    expect(indemnity).not.toMatch(/insu|unauthori[sz]ed|autorizad|авторизован|未经授权|دون علمه/i);
    expect(indemnity.match(/^- /gm)).toHaveLength(2);
  });
});

// How each privacy policy names the connection country and the AI provider in the AI Coach section
const AI_COACH_COUNTRY: Record<string, { country: string; provider: string }> = {
  fr: { country: "le pays de ta connexion", provider: "prestataire d'intelligence artificielle" },
  en: { country: "the country of your connection", provider: "artificial intelligence provider" },
  es: { country: "el país de tu conexión", provider: "proveedor de inteligencia artificial" },
  pt: { country: "o país da sua ligação", provider: "fornecedor de inteligência artificial" },
  ru: { country: "страна подключения", provider: "поставщику услуг искусственного интеллекта" },
  "zh-CN": { country: "您连接时所在的国家/地区", provider: "人工智能服务商" },
  ar: { country: "بلد اتصالك", provider: "مزوّدنا للذكاء الاصطناعي" },
};

describe("privacy policy", () => {
  it.each(locales)("%s lists the connection country among what the AI Coach sends to the AI provider", async (locale) => {
    const { source } = await readLocalizedMdxSource("privacy-policy", locale);
    const { country, provider } = AI_COACH_COUNTRY[locale];
    const label = `**${country.toLowerCase()}**`;
    // The AI Coach section is the one with an item of its own on the country
    const section = source.split(/^(?=### )/m).find((part) => part.toLowerCase().includes(label)) ?? "";
    const items = section.split("\n").filter((line) => line.startsWith("- **"));
    // "What is sent" comes first
    expect(items[0]?.toLowerCase()).toContain(country.toLowerCase());
    // The country's own item says it goes to the AI provider
    expect(items.find((item) => item.toLowerCase().includes(label))).toContain(provider);
  });

  it.each(locales)("%s says GitHub makes, tests and keeps the weekly encrypted copy of the database", async (locale) => {
    const { source } = await readLocalizedMdxSource("privacy-policy", locale);
    const github = source.split("\n").find((line) => line.startsWith("- **GitHub**")) ?? "";
    expect(github).toMatch(/restaur|restor|восстанов|恢复|استعادت/);
    expect(github).toMatch(/\b30\b/);
  });

  it("is written in the Portuguese of Portugal, like the terms and the app, and addresses the member formally", async () => {
    const brazilian = new RegExp(`(?<!\\p{L})(${BRAZILIAN_WORDS.join("|")})(?!\\p{L})`, "iu");
    const informal = /(?<!\p{L})(tu|teu|tua|teus|tuas)(?!\p{L})|\p{L}-te(?!\p{L})/iu;
    for (const slug of ["privacy-policy", "terms"]) {
      const { source } = await readLocalizedMdxSource(slug, "pt");
      expect({ slug, brazilian: source.match(brazilian)?.[0] ?? null }).toEqual({ slug, brazilian: null });
      expect({ slug, informal: source.match(informal)?.[0] ?? null }).toEqual({ slug, informal: null });
    }
  });
});
