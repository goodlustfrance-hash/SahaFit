import { describe, expect, it } from "vitest";

import { runningHistoryFr } from "./running-history.fr";
import { runningHistoryEn } from "./running-history.en";

/** "a.b.c" paths of every string, with the {params} each one uses. */
function flatten(value: unknown, prefix = ""): Map<string, string[]> {
  const out = new Map<string, string[]>();
  if (typeof value === "string") {
    out.set(prefix, [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort());
    return out;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    for (const [path, params] of flatten(child, prefix ? `${prefix}.${key}` : key)) out.set(path, params);
  }
  return out;
}

describe("running_history translations", () => {
  const en = flatten(runningHistoryEn);
  const fr = flatten(runningHistoryFr);

  it("has exactly the same keys in English and French", () => {
    expect([...fr.keys()].sort()).toEqual([...en.keys()].sort());
  });

  it("uses the same parameters in both languages", () => {
    for (const [path, params] of en) expect({ path, params: fr.get(path) }).toEqual({ path, params });
  });

  it("has no empty text", () => {
    const texts = (value: unknown): string[] =>
      typeof value === "string" ? [value] : Object.values(value as Record<string, unknown>).flatMap(texts);
    for (const text of [...texts(runningHistoryEn), ...texts(runningHistoryFr)]) expect(text.trim()).not.toBe("");
  });
});
