import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

import { markReported } from "./send-ai-report";
import { AiReportButton } from "./ai-report-button";

import type { ComponentProps } from "react";

// The keys themselves stand for the texts
vi.mock("locales/client", () => ({ useI18n: () => (key: string) => key }));

const html = (props: Partial<ComponentProps<typeof AiReportButton>> = {}) =>
  renderToStaticMarkup(
    createElement(AiReportButton, {
      namespace: "ai_coach",
      source: "coach",
      label: "Signaler cette réponse du coach IA",
      excerpt: "Une réponse",
      messageId: "m1",
      reportKey: "coach:m1",
      ...props,
    }),
  );

describe("AiReportButton", () => {
  it("is a collapsed button named after what it reports, with the visible word of its feature and a 40px target", () => {
    const markup = html();
    expect(markup).toContain("aria-label=\"Signaler cette réponse du coach IA\"");
    expect(markup).toContain("aria-expanded=\"false\"");
    expect(markup).toContain("type=\"button\"");
    expect(markup).toContain("ai_coach.report.action");
    expect(markup).toMatch(/min-h-10 min-w-10/);
    // Closed: no confirm yet
    expect(markup).not.toContain("<form");
  });

  it("takes the texts and colours of the Chef IA", () => {
    const markup = html({ namespace: "fridge", source: "chef", label: "Signaler ce menu proposé par le Chef IA", reportKey: "chef:menu:1" });
    expect(markup).toContain("fridge.report.action");
    expect(markup).toContain("focus-visible:outline-emerald-500");
    expect(markup).not.toContain("ai_coach.report");
  });

  it("shows an item reported earlier in the visit as already reported, without a button to report it again", () => {
    markReported("coach:m2");
    const markup = html({ messageId: "m2", reportKey: "coach:m2" });
    expect(markup).toContain("role=\"status\"");
    expect(markup).toContain("ai_coach.report.already");
    expect(markup).not.toContain("<button");
  });
});
