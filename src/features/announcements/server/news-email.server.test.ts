import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  listUnsubscribeHeaders,
  setNewsEmailOptIn,
  signUnsubscribeToken,
  unsubscribeConfirmationPath,
  unsubscribeFromNews,
  unsubscribeUrl,
  verifyUnsubscribeToken,
} from "./news-email.server";

const mocks = vi.hoisted(() => ({ prisma: { user: { findUnique: vi.fn(), updateMany: vi.fn(), update: vi.fn() } } }));
vi.mock("@/shared/lib/prisma", () => ({ prisma: mocks.prisma }));

const SECRET = "test-secret-of-at-least-32-characters!!";

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", SECRET);
  mocks.prisma.user.findUnique.mockReset().mockResolvedValue({ locale: "es" });
  mocks.prisma.user.updateMany.mockReset().mockResolvedValue({ count: 1 });
  mocks.prisma.user.update.mockReset().mockResolvedValue({});
  vi.spyOn(console, "info").mockImplementation(() => undefined);
});

describe("unsubscribe token", () => {
  it("names the member it was made for", () => {
    const token = signUnsubscribeToken("user-Ab_1");
    expect(token).toMatch(/^n1\.[\w-]+\.[\w-]+$/);
    expect(verifyUnsubscribeToken(token)).toBe("user-Ab_1");
  });

  it("refuses an altered token, one signed with another secret and garbage", () => {
    const token = signUnsubscribeToken("user-1");
    const [version, id, signature] = token.split(".");
    const otherId = Buffer.from("user-2").toString("base64url");
    expect(verifyUnsubscribeToken(`${version}.${otherId}.${signature}`)).toBeNull();
    expect(verifyUnsubscribeToken(`${version}.${id}.${signature.slice(0, -2)}AA`)).toBeNull();
    expect(verifyUnsubscribeToken(signUnsubscribeToken("user-1", "another-secret-of-32-characters!!!!"))).toBeNull();
    for (const bad of [null, "", "n1", "n1..", "n2.abc.def", `${token}.extra`, "x".repeat(500)])
      expect(verifyUnsubscribeToken(bad)).toBeNull();
  });

  it("goes in the e-mail's link and its one-click headers", () => {
    const url = unsubscribeUrl("user-1", "https://saha-fit.com");
    expect(url).toMatch(/^https:\/\/saha-fit\.com\/api\/announcements\/unsubscribe\?token=n1\./);
    expect(verifyUnsubscribeToken(new URL(url).searchParams.get("token"))).toBe("user-1");
    expect(listUnsubscribeHeaders(url)).toEqual({ "List-Unsubscribe": `<${url}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
  });
});

describe("unsubscribeFromNews", () => {
  it("turns the e-mails off for the member of the token and gives their language", async () => {
    expect(await unsubscribeFromNews(signUnsubscribeToken("user-1"))).toEqual({ status: "ok", locale: "es" });
    expect(mocks.prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: "user-1", newsEmailOptIn: true },
      data: { newsEmailOptIn: false, newsEmailOptInAt: null },
    });
  });

  it("says ok for an account gone, and changes nothing for a bad token", async () => {
    mocks.prisma.user.findUnique.mockResolvedValue(null);
    expect(await unsubscribeFromNews(signUnsubscribeToken("gone"))).toEqual({ status: "ok", locale: "fr" });
    mocks.prisma.user.updateMany.mockClear();
    expect(await unsubscribeFromNews("n1.forged.token")).toEqual({ status: "invalid", locale: "fr" });
    expect(mocks.prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it("confirms on a page of the member's language", () => {
    expect(unsubscribeConfirmationPath("ar", "ok")).toBe("/ar/unsubscribed?status=ok");
    expect(unsubscribeConfirmationPath("xx", "invalid")).toBe("/fr/unsubscribed?status=invalid");
  });
});

describe("setNewsEmailOptIn", () => {
  it("records when it was turned on, and clears it when turned off", async () => {
    const now = new Date("2026-10-09T10:00:00Z");
    await setNewsEmailOptIn("user-1", true, now);
    expect(mocks.prisma.user.update).toHaveBeenLastCalledWith({
      where: { id: "user-1" },
      data: { newsEmailOptIn: true, newsEmailOptInAt: now },
    });
    await setNewsEmailOptIn("user-1", false, now);
    expect(mocks.prisma.user.update).toHaveBeenLastCalledWith({
      where: { id: "user-1" },
      data: { newsEmailOptIn: false, newsEmailOptInAt: null },
    });
  });
});
