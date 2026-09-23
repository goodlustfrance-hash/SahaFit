"use client";

import { createI18nClient } from "next-international/client";

import fr from "./fr";

// NOTE: Also update middleware.ts to support locale
export const languages = ["fr", "en", "ar", "es", "pt", "ru", "zh-CN"];

export const { useI18n, useScopedI18n, I18nProviderClient, useChangeLocale, defineLocale, useCurrentLocale } = createI18nClient(
  {
    en: async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      return import("./en");
    },
    fr: async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      return import("./fr");
    },
    es: async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      return import("./es");
    },
    "zh-CN": async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      return import("./zh-CN");
    },
    ru: async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      return import("./ru");
    },
    pt: async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      return import("./pt");
    },
    ar: async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      return import("./ar");
    },
  },
  {
    // Uncomment to set base path
    // basePath: '/base',
    // Uncomment to use custom segment name
    // segmentName: 'locale',
    // Uncomment to set fallback locale
    fallbackLocale: fr,
  },
);

export type TFunction = Awaited<ReturnType<typeof useI18n>>;