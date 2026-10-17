import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ programFindFirst: vi.fn() }));

vi.mock("@/shared/lib/prisma", () => ({ prisma: { program: { findFirst: mocks.programFindFirst } } }));

import { getProgramBySlug } from "../actions/get-program-by-slug.action";
import { notBannedOwnerWhere } from "./banned-owner";

import { isBanActive, notBannedWhere } from "@/features/admin/users/model/user-admin";

interface Owner {
  banned: boolean | null;
  banExpires: Date | null;
}

/**
 * The part of Prisma's where the fragment uses, read the way PostgreSQL does: `{ field: null }` is IS NULL, and a
 * comparison with a NULL column is never true (`banned = false` and `banExpires <= now` both drop a NULL row).
 */
function matches(where: Record<string, any>, row: Record<string, any>): boolean {
  return Object.entries(where).every(([key, condition]) => {
    if (key === "OR") return (condition as Record<string, any>[]).some((part) => matches(part, row));
    if (key === "owner") return row.owner !== null && matches(condition.is, row.owner);
    const value = row[key];
    if (condition === null) return value === null;
    if (value === null) return false;
    if (condition instanceof Object && "lte" in condition) return value.getTime() <= condition.lte.getTime();
    return value === condition;
  });
}

const now = new Date("2026-10-17T10:00:00Z");
const OWNERS: Record<string, Owner> = {
  "never banned (NULL)": { banned: null, banExpires: null },
  "never banned (false)": { banned: false, banExpires: null },
  "lifted (false, old end date kept)": { banned: false, banExpires: new Date("2026-10-20T00:00:00Z") },
  "banned for good": { banned: true, banExpires: null },
  "banned for 7 days": { banned: true, banExpires: new Date("2026-10-20T00:00:00Z") },
  "ban ended (better-auth clears it at the next sign-in)": { banned: true, banExpires: new Date("2026-10-16T00:00:00Z") },
  "ban ending right now": { banned: true, banExpires: now },
};

describe("the programs of a banned owner", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("lets through exactly the accounts whose ban is not running, NULL included", () => {
    for (const [label, owner] of Object.entries(OWNERS)) {
      expect({ label, shown: matches(notBannedWhere(now), owner) }).toEqual({ label, shown: !isBanActive(owner, now) });
    }
  });

  it("keeps SahaFit's catalogue (no owner) and hides a program while its owner is banned", () => {
    const where = notBannedOwnerWhere(now);
    expect(matches(where, { ownerId: null, owner: null })).toBe(true);
    expect(matches(where, { ownerId: "c1", owner: OWNERS["never banned (NULL)"] })).toBe(true);
    expect(matches(where, { ownerId: "c1", owner: OWNERS["ban ended (better-auth clears it at the next sign-in)"] })).toBe(true);
    expect(matches(where, { ownerId: "c1", owner: OWNERS["banned for good"] })).toBe(false);
    expect(matches(where, { ownerId: "c1", owner: OWNERS["banned for 7 days"] })).toBe(false);
  });

  it("is a read-time filter: the program page, its API and its link preview all ask for it", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    mocks.programFindFirst.mockResolvedValue(null);
    await expect(getProgramBySlug("force-abc12345")).resolves.toBeNull();
    const { where } = mocks.programFindFirst.mock.calls[0][0];
    expect(where).toMatchObject({ visibility: "PUBLISHED", isActive: true, AND: [notBannedOwnerWhere(now)] });
    // The slugs keep their own OR
    expect(where.OR).toHaveLength(6);
  });
});
