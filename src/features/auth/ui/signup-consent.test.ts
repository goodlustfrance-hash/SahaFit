import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement, Fragment } from "react";
import zhCN from "locales/zh-CN";
import ru from "locales/ru";
import pt from "locales/pt";
import fr from "locales/fr";
import es from "locales/es";
import en from "locales/en";
import ar from "locales/ar";

import { SignUpConsent } from "./SignUpConsent";

import { paths } from "@/shared/constants/paths";

// The t() of next-international itself, given each locale's real messages below: the links land where each sentence puts them
const { useI18n, I18nClientContext } = await vi.hoisted(async () => {
  const { createI18nClient } = await import("next-international/client");
  return createI18nClient<Record<string, () => Promise<{ default: Record<string, string> }>>>({});
});
const currentLocale = vi.hoisted(() => ({ value: "fr" }));
vi.mock("locales/client", () => ({ useI18n, useCurrentLocale: () => currentLocale.value }));

const locales = { fr, en, es, pt, ru, "zh-CN": zhCN, ar };

// Nested scopes as "scope.key", like the provider of next-international stores them
const flatten = (messages: object, prefix = ""): Record<string, string> =>
  Object.fromEntries(
    Object.entries(messages).flatMap(([key, value]) =>
      typeof value === "string" ? [[prefix + key, value]] : Object.entries(flatten(value, `${prefix}${key}.`)),
    ),
  );

const html = (locale: keyof typeof locales, className?: string) => {
  currentLocale.value = locale;
  return renderToStaticMarkup(
    createElement(
      I18nClientContext.Provider,
      { value: { locale, localeContent: flatten(locales[locale]) } },
      createElement(SignUpConsent, { className }),
    ),
  );
};
// A text as the markup escapes it (ex: the apostrophe of "Conditions d'utilisation")
const escaped = (text: string) => renderToStaticMarkup(createElement(Fragment, null, text));
const links = (markup: string) =>
  [...markup.matchAll(/<a ([^>]*)>(.*?)<\/a>/g)].map(([, attributes, label]) => ({
    href: attributes.match(/href="([^"]*)"/)?.[1],
    className: attributes.match(/class="([^"]*)"/)?.[1],
    label,
  }));
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();

describe.each(Object.entries(locales))("%s sign-up consent texts", (_, messages) => {
  it("state the minimum age and leave a {terms} and a {privacy} placeholder, each once, with non-empty labels", () => {
    expect(messages.register_consent).toMatch(/\b18\b/);
    expect(placeholders(messages.register_consent)).toEqual(["privacy", "terms"]);
    expect(messages.register_consent_terms.trim()).not.toBe("");
    expect(messages.register_consent_privacy.trim()).not.toBe("");
  });
});

describe.each(Object.keys(locales) as (keyof typeof locales)[])("SignUpConsent in %s", (locale) => {
  const messages = locales[locale];

  it("shows the whole sentence in small muted text, the Terms of Use and the Privacy Policy linked inside it", () => {
    const markup = html(locale);
    const linkClassName = "font-medium text-primary underline-offset-4 hover:underline";

    expect(markup).toMatch(/^<p class="text-muted-foreground text-center text-sm">.*<\/p>$/);
    expect(links(markup)).toHaveLength(2);
    expect(links(markup)).toEqual(
      expect.arrayContaining([
        { href: `/${locale}${paths.terms}`, className: linkClassName, label: escaped(messages.register_consent_terms) },
        { href: `/${locale}${paths.privacy}`, className: linkClassName, label: escaped(messages.register_consent_privacy) },
      ]),
    );
    expect(markup.replace(/<[^>]*>/g, "")).toBe(
      escaped(
        messages.register_consent
          .replace("{terms}", messages.register_consent_terms)
          .replace("{privacy}", messages.register_consent_privacy),
      ),
    );
  });
});

describe("SignUpConsent className", () => {
  it("adds to the muted line, and wins over a class it conflicts with", () => {
    expect(html("fr", "mt-4")).toMatch(/^<p class="text-muted-foreground text-center text-sm mt-4">/);
    expect(html("fr", "text-xs")).toMatch(/^<p class="text-muted-foreground text-center text-xs">/);
  });
});
