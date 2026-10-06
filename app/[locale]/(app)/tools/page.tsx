import React from "react";
import Link from "next/link";
import Image from "next/image";
import { Metadata } from "next";
import { CalculatorIcon, ChefHat, HeartIcon, DumbbellIcon, RepeatIcon, Sparkles, ZapIcon } from "lucide-react";
import { getI18n } from "locales/server";

import { pageMetadata } from "@/shared/lib/page-metadata";
import { hiitHref } from "@/features/hiit/hiit-paths";

interface FitnessTool {
  id: string;
  icon: React.ReactNode;
  emoji: string;
  gradientFrom: string;
  gradientTo: string;
  href: string;
  coming_soon?: boolean;
}

const fitnessTools: FitnessTool[] = [
  {
    id: "calorie-calculator",
    icon: <CalculatorIcon className="w-8 h-8" />,
    emoji: "SahaFitChief.png",
    gradientFrom: "from-[#f59e0b]",
    gradientTo: "to-[#f59e0b]",
    href: "/tools/calorie-calculator",
  },
  {
    id: "bmi-calculator",
    icon: <HeartIcon className="w-8 h-8" />,
    emoji: "SahaFitLove.png",
    gradientFrom: "from-[#f59e0b]",
    gradientTo: "to-[#EF4444]",
    href: "/tools/bmi-calculator",
  },
  {
    id: "fridge-chef",
    icon: <ChefHat className="w-8 h-8" />,
    emoji: "SahaFitChief.png",
    gradientFrom: "from-[#10b981]",
    gradientTo: "to-[#f59e0b]",
    href: "/tools/chef-ia",
  },
  {
    id: "heart-rate-calculator",
    icon: <HeartIcon className="w-8 h-8" />,
    emoji: "SahaFitMedical.png",
    gradientFrom: "from-[#8B5CF6]",
    gradientTo: "to-[#7C3AED]",
    href: "/tools/heart-rate-zones",
  },
  {
    id: "one-rep-max",
    icon: <DumbbellIcon className="w-8 h-8" />,
    emoji: "SahaFitRich.png",
    gradientFrom: "from-[#F59E0B]",
    gradientTo: "to-[#EF4444]",
    href: "/tools/one-rep-max",
  },
];

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getI18n();

  return {
    ...pageMetadata({ locale, path: "/tools", title: t("tools.meta.title"), description: t("tools.meta.description") }),
    keywords: t("tools.meta.keywords"),
  };
}

/** The HIIT timer, first card: a module of its own (/hiit), its texts live in the "hiit" namespace. */
function hiitTool(locale: string): FitnessTool {
  return {
    id: "hiit",
    icon: <ZapIcon className="w-8 h-8" />,
    emoji: "SahaFitExhausted.png",
    gradientFrom: "from-[#b45309]",
    gradientTo: "to-[#fbbf24]",
    href: hiitHref(locale),
  };
}

/** The AI coach, first card: it answers from the member's profile and opens the other tools (texts of the home tile). */
function aiCoachTool(locale: string): FitnessTool {
  return {
    id: "ai-coach",
    icon: <Sparkles className="w-8 h-8" />,
    // The SF sphere of the AI coach's picture (public/images/home/ai_coach.webp), cut round
    emoji: "SahaFitAiCoach.webp",
    gradientFrom: "from-[#f59e0b]",
    gradientTo: "to-[#ea580c]",
    href: `/${locale}/ai-coach`,
  };
}

export default async function ToolsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getI18n();
  const tools = [aiCoachTool(locale), hiitTool(locale), ...fitnessTools];
  const toolTitle = (tool: FitnessTool) =>
    tool.id === "ai-coach"
      ? t("home.services.ai_coach.title")
      : tool.id === "hiit"
        ? t("hiit.card_title")
        : tool.id === "fridge-chef"
          ? t("fridge.card_title")
          : t(`tools.${tool.id}.title` as keyof typeof t);
  const toolDescription = (tool: FitnessTool) =>
    tool.id === "ai-coach"
      ? t("home.services.ai_coach.text")
      : tool.id === "hiit"
        ? t("hiit.card_description")
        : tool.id === "fridge-chef"
          ? t("fridge.card_description")
          : t(`tools.${tool.id}.description` as keyof typeof t);

  return (
    <div className="light:bg-white dark:bg-base-200">
      <div className="container mx-auto px-4 py-8 sm:py-12">
        <div className="mb-8 sm:mb-12 text-center">
          <h1 className="text-4xl sm:text-5xl font-bold mb-4 bg-gradient-to-r from-[#f59e0b] to-[#fbbf24] bg-clip-text text-transparent">
            {t("tools.title")}
          </h1>
          <p className="text-lg sm:text-xl text-base-content/70 max-w-2xl mx-auto">{t("tools.subtitle")}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
          {tools.map((tool) => {
            const sharedClassName = `group relative overflow-hidden rounded-2xl border backdrop-blur-sm transition-all duration-300 ${
              tool.coming_soon
                ? "border-base-content/20 bg-base-200/30 cursor-not-allowed opacity-60 dark:border-base-content/10 dark:bg-base-200/20"
                : "border-base-content bg-base-200/50 hover:scale-[1.02] hover:border-primary/50 dark:border-base-content/10 dark:bg-base-200/50"
            }`;

            if (tool.coming_soon) {
              return (
                <div className={sharedClassName} key={tool.id}>
                  <div
                    className={`absolute inset-0 bg-gradient-to-br ${tool.gradientFrom} ${tool.gradientTo} ${
                      tool.coming_soon ? "opacity-5" : "opacity-0 transition-opacity duration-300 group-hover:opacity-10"
                    }`}
                  />

                  <div className="relative p-6 sm:p-8">
                    <div className="flex items-start justify-between mb-4">
                      <div
                        className={`p-3 rounded-xl bg-gradient-to-br ${tool.gradientFrom} ${tool.gradientTo} text-white ${
                          tool.coming_soon ? "opacity-50" : ""
                        }`}
                      >
                        {tool.icon}
                      </div>
                      <div
                        className={`relative w-12 h-12 transition-opacity ${
                          tool.coming_soon ? "opacity-30" : "opacity-80 group-hover:opacity-100"
                        }`}
                      >
                        <Image
                          alt="SahaFit Emoji"
                          className="object-contain"
                          height={48}
                          src={`/images/emojis/${tool.emoji}`}
                          width={48}
                        />
                      </div>
                    </div>

                    <h3 className={`text-xl sm:text-2xl font-bold mb-2 ${tool.coming_soon ? "text-base-content/50" : "text-base-content"}`}>
                      {toolTitle(tool)}
                    </h3>
                    <p className={`text-sm sm:text-base ${tool.coming_soon ? "text-base-content/40" : "text-base-content/70"}`}>
                      {toolDescription(tool)}
                    </p>

                    {tool.coming_soon && (
                      <div className="mt-4 inline-flex items-center px-3 py-1 rounded-full bg-base-content/10 text-xs font-medium text-base-content/60">
                        {t("commons.coming_soon")}
                      </div>
                    )}

                    {!tool.coming_soon && (
                      <div className="mt-4 flex items-center gap-2 text-primary">
                        <span className="text-sm font-medium">{t("tools.try_now")}</span>
                        <svg
                          className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
                        </svg>
                      </div>
                    )}
                  </div>
                </div>
              );
            }

            return (
              <Link className={sharedClassName} href={tool.href} key={tool.id}>
                <div
                  className={`absolute inset-0 bg-gradient-to-br ${tool.gradientFrom} ${tool.gradientTo} ${
                    tool.coming_soon ? "opacity-5" : "opacity-0 transition-opacity duration-300 group-hover:opacity-10"
                  }`}
                />

                <div className="relative p-6 sm:p-8">
                  <div className="flex items-start justify-between mb-4">
                    <div
                      className={`p-3 rounded-xl bg-gradient-to-br ${tool.gradientFrom} ${tool.gradientTo} text-white ${
                        tool.coming_soon ? "opacity-50" : ""
                      }`}
                    >
                      {tool.icon}
                    </div>
                    <div
                      className={`relative w-12 h-12 transition-opacity ${
                        tool.coming_soon ? "opacity-30" : "opacity-80 group-hover:opacity-100"
                      }`}
                    >
                      <Image
                        alt="SahaFit Emoji"
                        className="object-contain"
                        height={48}
                        src={`/images/emojis/${tool.emoji}`}
                        width={48}
                      />
                    </div>
                  </div>

                  <h3 className={`text-xl sm:text-2xl font-bold mb-2 ${tool.coming_soon ? "text-base-content/50" : "text-base-content"}`}>
                    {toolTitle(tool)}
                  </h3>
                  <p className={`text-sm sm:text-base ${tool.coming_soon ? "text-base-content/40" : "text-base-content/70"}`}>
                    {toolDescription(tool)}
                  </p>

                  {tool.coming_soon && (
                    <div className="mt-4 inline-flex items-center px-3 py-1 rounded-full bg-base-content/10 text-xs font-medium text-base-content/60">
                      {t("commons.coming_soon")}
                    </div>
                  )}

                  {!tool.coming_soon && (
                    <div className="mt-4 flex items-center gap-2 text-primary">
                      <span className="text-sm font-medium">{t("tools.try_now")}</span>
                      <svg
                        className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path d="M9 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
                      </svg>
                    </div>
                  )}
                </div>
              </Link>
            );
          })}
        </div>

        <div className="mt-6 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-base-200/50 backdrop-blur-sm border border-base-content/10">
            <RepeatIcon className="w-5 h-5 text-primary" />
            <span className="text-sm text-base-content/70">{t("tools.moreComingSoon")}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
