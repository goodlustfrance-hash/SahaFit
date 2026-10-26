import { describe, expect, it } from "vitest";

import { CALCULATOR_PAGES } from "./calculator-pages";
import { isMembersOnlyPath } from "./access";

import { staticPageExists } from "@/shared/lib/test-utils/app-routes";

describe("calculator pages named in the structured data", () => {
  it("are pages of app/[locale]/(app)/tools that visitors can open", () => {
    for (const [name, pagePath] of Object.entries(CALCULATOR_PAGES)) {
      expect({ name, pagePath, exists: staticPageExists(pagePath), membersOnly: isMembersOnlyPath(pagePath) }).toEqual({
        name,
        pagePath,
        exists: true,
        membersOnly: false,
      });
    }
  });

  it("tells a missing page from an existing one", () => {
    // The addresses Search Console found in the JSON-LD, and the calorie formulas without their hub
    for (const pagePath of ["/tools/pediatric-calculator", "/tools/adjusted-calculator", "/tools/bmi-comparison", "/tools/standard-calculator", "/tools/macro-calculator", "/tools/cunningham-calculator"]) {
      expect({ pagePath, exists: staticPageExists(pagePath) }).toEqual({ pagePath, exists: false });
    }
    for (const pagePath of ["", "/seance", "/legal/privacy", "/tools"]) {
      expect({ pagePath, exists: staticPageExists(pagePath) }).toEqual({ pagePath, exists: true });
    }
  });
});
