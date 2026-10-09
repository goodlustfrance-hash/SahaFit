import { beforeEach, describe, expect, it, vi } from "vitest";

import { GET, POST } from "./route";

const mocks = vi.hoisted(() => ({ unsubscribeFromNews: vi.fn() }));
vi.mock("@/features/announcements/server/news-email.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/announcements/server/news-email.server")>()),
  unsubscribeFromNews: mocks.unsubscribeFromNews,
}));
vi.mock("@/shared/lib/prisma", () => ({ prisma: {} }));

const url = "https://saha-fit.com/api/announcements/unsubscribe?token=n1.abc.def";

beforeEach(() => {
  mocks.unsubscribeFromNews.mockReset().mockResolvedValue({ status: "ok", locale: "es" });
});

describe("/api/announcements/unsubscribe", () => {
  it("turns the e-mails off and opens the confirmation page in the member's language", async () => {
    const response = await GET(new Request(url));
    expect(mocks.unsubscribeFromNews).toHaveBeenCalledWith("n1.abc.def");
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://saha-fit.com/es/unsubscribed?status=ok");
  });

  it("says so on the page for a link that is not valid", async () => {
    mocks.unsubscribeFromNews.mockResolvedValue({ status: "invalid", locale: "fr" });
    const response = await GET(new Request("https://saha-fit.com/api/announcements/unsubscribe"));
    expect(mocks.unsubscribeFromNews).toHaveBeenCalledWith(null);
    expect(response.headers.get("location")).toBe("https://saha-fit.com/fr/unsubscribed?status=invalid");
  });

  it("answers the mailbox's one-click POST without a page", async () => {
    const response = await POST(new Request(url, { method: "POST", body: "List-Unsubscribe=One-Click" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    mocks.unsubscribeFromNews.mockResolvedValue({ status: "invalid", locale: "fr" });
    expect((await POST(new Request(url, { method: "POST" }))).status).toBe(400);
  });
});
