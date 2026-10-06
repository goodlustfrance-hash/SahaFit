import { describe, expect, it } from "vitest";
import zhCN from "locales/zh-CN";
import ru from "locales/ru";
import pt from "locales/pt";
import fr from "locales/fr";
import es from "locales/es";
import en from "locales/en";
import ar from "locales/ar";

/** Keys of a nested locale object, plural forms counted once ("week.streak#one" -> "week.streak"). */
const keysOf = (value: unknown, prefix = ""): string[] =>
  typeof value === "string"
    ? [prefix.split("#")[0]]
    : Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => keysOf(child, prefix ? `${prefix}.${key}` : key));

/** Groups of French keys that nothing on screen reads (old texts kept in the files): not required in every language. */
const UNUSED = ["bmi-calculator.health_risks.", "tools.heart-rate-zones.cta."];

describe.each(Object.entries({ en, es, pt, ru, "zh-CN": zhCN, ar }))("%s", (_, messages) => {
  it("has every French key, so no French text is shown in its place", () => {
    const keys = new Set(keysOf(messages));
    const missing = [...new Set(keysOf(fr))].filter((key) => !keys.has(key) && !UNUSED.some((group) => key.startsWith(group)));
    expect(missing).toEqual([]);
  });
});
