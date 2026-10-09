import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { deliverAnnouncement, deliveryProgress } from "./deliver-announcement.server";

/**
 * The sending against a small in-memory database: the announcement row (cursors, counters, dates) and the members,
 * so that what matters can be checked: every member once, never twice, in batches, going on where it stopped.
 */

interface Member {
  id: string;
  email: string;
  locale: string | null;
  device: boolean;
  optIn: boolean;
  verified: boolean;
  banned: boolean | null;
}

type Row = Record<string, unknown> & { id: string };

const mocks = vi.hoisted(() => ({
  db: { announcement: null as (Record<string, unknown> & { id: string }) | null, members: [] as unknown[] },
  sendPushToUsers: vi.fn(),
  sendEmail: vi.fn(),
  env: { SMTP_HOST: "smtp.test" as string | undefined },
  /** Runs before a claim: lets a test move the cursor as another run would */
  beforeClaim: null as null | (() => void),
}));

const db = mocks.db as { announcement: Row | null; members: Member[] };

/** Prisma's where on the announcement, as deliver-announcement.server.ts writes it (equality, null) */
const matches = (row: Row, where: Record<string, unknown>) => Object.entries(where).every(([key, value]) => (row[key] ?? null) === value);

function apply(row: Row, data: Record<string, unknown>) {
  for (const [key, value] of Object.entries(data)) {
    if (value && typeof value === "object" && "increment" in value)
      row[key] = (row[key] as number) + (value as { increment: number }).increment;
    else row[key] = value;
  }
}

/** The members a batch asks for: after the cursor, by id; with a device (push) or opted in and verified (e-mail); not banned */
function findMembers({ where, take }: { where: { AND: Record<string, unknown>[] }; take: number }) {
  const [after, ...rest] = where.AND;
  const cursor = (after.id as { gt: string } | undefined)?.gt;
  const emailQuery = rest.some((part) => "newsEmailOptIn" in part);
  return db.members
    .filter((member) => (cursor ? member.id > cursor : true))
    .filter((member) => member.banned !== true)
    .filter((member) => (emailQuery ? member.optIn && member.verified : member.device))
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .slice(0, take)
    .map(({ id, email, locale }) => (emailQuery ? { id, email, locale } : { id, locale }));
}

vi.mock("@/shared/lib/prisma", () => {
  const store = mocks.db as { announcement: Row | null; members: Member[] };
  return {
    prisma: {
      announcement: {
        findUnique: async ({ where }: { where: { id: string } }) =>
          store.announcement && store.announcement.id === where.id ? { ...store.announcement } : null,
        updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
          if ("pushCursor" in data || "emailCursor" in data) mocks.beforeClaim?.();
          if (!store.announcement || !matches(store.announcement, where)) return { count: 0 };
          apply(store.announcement, data);
          return { count: 1 };
        },
        update: async ({ data }: { data: Record<string, unknown> }) => {
          apply(store.announcement!, data);
          return { ...store.announcement };
        },
      },
      user: { findMany: async (query: { where: { AND: Record<string, unknown>[] }; take: number }) => findMembers(query) },
    },
  };
});
vi.mock("@/features/push/server/push.server", () => ({ sendPushToUsers: mocks.sendPushToUsers }));
vi.mock("@/shared/lib/mail/sendEmail", () => ({ sendEmail: mocks.sendEmail }));
vi.mock("@/env", () => ({ env: mocks.env }));
// The template itself has its own test: here only what it is given matters
vi.mock("@emails/AnnouncementEmail", () => ({ AnnouncementEmail: (props: unknown) => ({ template: "announcement", props }) }));

const member = (index: number, overrides: Partial<Member> = {}): Member => ({
  id: `user-${String(index).padStart(4, "0")}`,
  email: `m${index}@example.test`,
  locale: "fr",
  device: true,
  optIn: false,
  verified: true,
  banned: false,
  ...overrides,
});

const announcement = (overrides: Record<string, unknown> = {}): Row => ({
  id: "ann-1",
  status: "published",
  kind: "feature",
  content: {
    fr: { title: "Le Chef IA arrive", body: "Prends ton frigo en photo." },
    en: { title: "Chef AI is here", body: "Take a photo." },
  },
  linkUrl: "/fr/tools",
  imageUrl: null,
  eventAt: null,
  eventPlace: null,
  pushRequestedAt: null,
  pushCursor: null,
  pushSentCount: 0,
  pushSentAt: null,
  emailRequestedAt: null,
  emailCursor: null,
  emailSentCount: 0,
  emailFailedCount: 0,
  emailSentAt: null,
  ...overrides,
});

const pushedIds = () => mocks.sendPushToUsers.mock.calls.flatMap(([ids]) => ids as string[]);
const emailedTo = () => mocks.sendEmail.mock.calls.map(([payload]) => (payload as { to: string }).to);

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-of-at-least-32-characters!!");
  db.announcement = null;
  db.members = [];
  mocks.beforeClaim = null;
  mocks.env.SMTP_HOST = "smtp.test";
  mocks.sendPushToUsers.mockReset().mockImplementation(async (ids: string[]) => ids.length);
  mocks.sendEmail.mockReset().mockResolvedValue({});
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("push of an announcement", () => {
  it("reaches every member with a device once, in batches, in their language", async () => {
    db.members = [
      ...Array.from({ length: 450 }, (_, index) => member(index, { locale: index % 2 ? "en" : "fr" })),
      member(900, { device: false }),
      member(901, { banned: true }),
    ];
    db.announcement = announcement({ pushRequestedAt: new Date() });

    const progress = await deliverAnnouncement("ann-1");

    expect(progress).toMatchObject({
      done: true,
      push: { requested: true, done: true, sent: 450 },
      email: { requested: false, done: true },
    });
    const ids = pushedIds();
    expect(ids).toHaveLength(450);
    expect(new Set(ids).size).toBe(450);
    expect(ids).not.toContain("user-0900");
    expect(ids).not.toContain("user-0901");
    // 3 batches (200, 200, 50), one call per language in each
    expect(mocks.sendPushToUsers).toHaveBeenCalledTimes(6);
    expect(mocks.sendPushToUsers).toHaveBeenCalledWith(expect.any(Array), {
      title: "Chef AI is here",
      body: "Take a photo.",
      url: "/en?bell=open",
      tag: "announcement-ann-1",
    });
    expect(db.announcement!.pushSentAt).toBeInstanceOf(Date);
  });

  it("is never sent twice: a finished sending sends nothing more", async () => {
    db.members = [member(1), member(2)];
    db.announcement = announcement({ pushRequestedAt: new Date() });
    await deliverAnnouncement("ann-1");
    await deliverAnnouncement("ann-1");
    expect(pushedIds()).toEqual(["user-0001", "user-0002"]);
  });

  it("stops before the deadline and goes on where it stopped", async () => {
    db.members = Array.from({ length: 450 }, (_, index) => member(index));
    db.announcement = announcement({ pushRequestedAt: new Date() });

    // Not enough time for a batch: nothing is claimed
    expect(await deliverAnnouncement("ann-1", { deadline: Date.now() + 1000 })).toMatchObject({
      done: false,
      push: { done: false, sent: 0 },
    });
    expect(mocks.sendPushToUsers).not.toHaveBeenCalled();
    expect(db.announcement!.pushCursor).toBeNull();

    // The first batch takes 10 s of a 20 s budget: the second one (15 s needed) is left for the next call
    let clock = 1_000_000;
    const nowSpy = vi.spyOn(Date, "now").mockImplementation(() => clock);
    mocks.sendPushToUsers.mockImplementation(async (ids: string[]) => {
      clock += 10_000;
      return ids.length;
    });
    expect(await deliverAnnouncement("ann-1", { deadline: clock + 20_000 })).toMatchObject({ done: false, push: { sent: 200 } });
    nowSpy.mockRestore();
    expect(mocks.sendPushToUsers).toHaveBeenCalledTimes(1);
    expect(db.announcement!.pushCursor).toBe("user-0199");

    expect(await deliverAnnouncement("ann-1")).toMatchObject({ done: true, push: { sent: 450 } });
    expect(new Set(pushedIds()).size).toBe(450);
    expect(pushedIds()).toHaveLength(450);
  });

  it("leaves a batch to the run that claimed it first", async () => {
    db.members = [member(1), member(2), member(3)];
    db.announcement = announcement({ pushRequestedAt: new Date() });
    // Another run claims the batch between our read and our claim, and sends it
    mocks.beforeClaim = () => {
      mocks.beforeClaim = null;
      db.announcement!.pushCursor = "user-0003";
    };
    const progress = await deliverAnnouncement("ann-1");
    expect(pushedIds()).toEqual([]);
    expect(progress).toMatchObject({ push: { done: true } });
  });

  it("stops when the announcement is unpublished, and goes on once published again", async () => {
    db.members = [member(1)];
    db.announcement = announcement({ status: "unpublished", pushRequestedAt: new Date() });
    expect(await deliverAnnouncement("ann-1")).toMatchObject({ status: "unpublished", done: false });
    expect(mocks.sendPushToUsers).not.toHaveBeenCalled();
    db.announcement.status = "published";
    expect(await deliverAnnouncement("ann-1")).toMatchObject({ done: true });
    expect(pushedIds()).toEqual(["user-0001"]);
  });

  it("answers null for an announcement that does not exist", async () => {
    expect(await deliverAnnouncement("nope")).toBeNull();
    expect(await deliveryProgress("nope")).toBeNull();
  });
});

describe("e-mail of an announcement", () => {
  it("goes only to the members who opted in with a confirmed address, each in their language with their own unsubscribe link", async () => {
    db.members = [
      member(1, { optIn: true, locale: "en" }),
      member(2, { optIn: false }),
      member(3, { optIn: true, verified: false }),
      member(4, { optIn: true, banned: true }),
      member(5, { optIn: true, locale: "ar" }),
    ];
    db.announcement = announcement({ emailRequestedAt: new Date() });

    const progress = await deliverAnnouncement("ann-1");

    expect(progress).toMatchObject({ done: true, email: { requested: true, done: true, sent: 2, failed: 0, blocked: null } });
    expect(emailedTo()).toEqual(["m1@example.test", "m5@example.test"]);
    const [english, arabic] = mocks.sendEmail.mock.calls.map(([payload]) => payload);
    expect(english).toMatchObject({ subject: "New feature: Chef AI is here", from: "SahaFit <contact@saha-fit.com>" });
    expect(english.headers["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(english.headers["List-Unsubscribe"]).toMatch(/^<http.+\/api\/announcements\/unsubscribe\?token=n1\..+>$/);
    expect(english.react.props).toMatchObject({
      locale: "en",
      textLang: "en",
      title: "Chef AI is here",
      linkUrl: expect.stringMatching(/^http.+\/fr\/tools$/),
    });
    // Not translated into Arabic: the French text, in an Arabic e-mail
    expect(arabic.react.props).toMatchObject({ locale: "ar", textLang: "fr", title: "Le Chef IA arrive" });
    expect(english.headers["List-Unsubscribe"]).not.toBe(arabic.headers["List-Unsubscribe"]);
    expect(english.text).toContain("Take a photo.");
  });

  it("sends in batches of 20 and never twice", async () => {
    db.members = Array.from({ length: 45 }, (_, index) => member(index, { optIn: true }));
    db.announcement = announcement({ emailRequestedAt: new Date() });
    expect(await deliverAnnouncement("ann-1")).toMatchObject({ email: { done: true, sent: 45 } });
    await deliverAnnouncement("ann-1");
    expect(emailedTo()).toHaveLength(45);
    expect(new Set(emailedTo()).size).toBe(45);
  });

  it("counts a refused address as failed and goes on", async () => {
    db.members = [member(1, { optIn: true }), member(2, { optIn: true })];
    db.announcement = announcement({ emailRequestedAt: new Date() });
    mocks.sendEmail.mockRejectedValueOnce(Object.assign(new Error("550 no such user"), { code: "EENVELOPE" }));
    expect(await deliverAnnouncement("ann-1")).toMatchObject({ done: true, email: { sent: 1, failed: 1 } });
  });

  it("gives the batch back when the e-mail server refuses everything, and sends it once it answers again", async () => {
    db.members = [member(1, { optIn: true }), member(2, { optIn: true })];
    db.announcement = announcement({ emailRequestedAt: new Date() });
    mocks.sendEmail.mockRejectedValue(Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNECTION" }));

    expect(await deliverAnnouncement("ann-1")).toMatchObject({
      done: false,
      email: { done: false, sent: 0, failed: 0, blocked: "smtp_failing" },
    });
    expect(db.announcement!.emailCursor).toBeNull();

    mocks.sendEmail.mockReset().mockResolvedValue({});
    expect(await deliverAnnouncement("ann-1")).toMatchObject({ done: true, email: { sent: 2, blocked: null } });
    expect(emailedTo()).toEqual(["m1@example.test", "m2@example.test"]);
  });

  it("stops trying a server that does not answer after the first e-mails, and gives the whole batch back", async () => {
    db.members = Array.from({ length: 20 }, (_, index) => member(index, { optIn: true }));
    db.announcement = announcement({ emailRequestedAt: new Date() });
    // A host that drops packets: the transport gives up on the connection (SMTP_TIMEOUTS)
    mocks.sendEmail.mockRejectedValue(Object.assign(new Error("Connection timeout"), { code: "ETIMEDOUT" }));

    expect(await deliverAnnouncement("ann-1")).toMatchObject({ done: false, email: { sent: 0, failed: 0, blocked: "smtp_failing" } });
    // Only the first round (4 at a time): the 16 others would have waited as long
    expect(mocks.sendEmail).toHaveBeenCalledTimes(4);
    expect(db.announcement!.emailCursor).toBeNull();
  });

  describe("with a slow e-mail server", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("gives up on an e-mail that takes too long, counts it failed, gives the untried members back and never sends twice", async () => {
      db.members = Array.from({ length: 6 }, (_, index) => member(index, { optIn: true }));
      db.announcement = announcement({ emailRequestedAt: new Date() });
      // Never answers: the e-mail may still leave later, so it must not be given back
      mocks.sendEmail.mockImplementation(() => new Promise(() => undefined));

      const run = deliverAnnouncement("ann-1");
      await vi.advanceTimersByTimeAsync(15_000);
      expect(await run).toMatchObject({ done: false, email: { sent: 0, failed: 4, blocked: "smtp_failing" } });
      expect(db.announcement!.emailCursor).toBe("user-0003");

      mocks.sendEmail.mockReset().mockResolvedValue({});
      expect(await deliverAnnouncement("ann-1")).toMatchObject({ done: true, email: { sent: 2, failed: 4 } });
      expect(emailedTo()).toEqual(["m4@example.test", "m5@example.test"]);
    });

    it("starts no e-mail it has not the time to finish within the batch", async () => {
      db.members = Array.from({ length: 20 }, (_, index) => member(index, { optIn: true }));
      db.announcement = announcement({ emailRequestedAt: new Date() });
      // 6 s an e-mail: two rounds of 4 fit in the batch's 25 s, a third would end after it
      mocks.sendEmail.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve({}), 6_000)));

      const run = deliverAnnouncement("ann-1", { deadline: Date.now() + 30_000 });
      await vi.advanceTimersByTimeAsync(12_000);
      expect(await run).toMatchObject({ done: false, email: { sent: 8, failed: 0, blocked: null } });
      expect(db.announcement!.emailCursor).toBe("user-0007");
      expect(db.announcement!.emailSentAt).toBeNull();

      mocks.sendEmail.mockReset().mockResolvedValue({});
      expect(await deliverAnnouncement("ann-1")).toMatchObject({ done: true, email: { sent: 20 } });
      expect(emailedTo()).toHaveLength(12);
      expect(emailedTo()[0]).toBe("m8@example.test");
    });
  });

  it("puts a page of the site in each member's language", async () => {
    db.members = [member(1, { optIn: true, locale: "en" }), member(2, { optIn: true, locale: null })];
    db.announcement = announcement({ emailRequestedAt: new Date(), linkUrl: "/pilates" });
    await deliverAnnouncement("ann-1");
    const [english, french] = mocks.sendEmail.mock.calls.map(([payload]) => payload);
    expect(english.react.props.linkUrl).toMatch(/^http.+\/en\/pilates$/);
    expect(french.react.props.linkUrl).toMatch(/^http.+\/fr\/pilates$/);
    expect(english.text).toMatch(/\/en\/pilates/);
  });

  it("waits for an e-mail server without using anything up, after sending the push", async () => {
    mocks.env.SMTP_HOST = undefined;
    db.members = [member(1, { optIn: true })];
    db.announcement = announcement({ pushRequestedAt: new Date(), emailRequestedAt: new Date() });
    expect(await deliverAnnouncement("ann-1")).toMatchObject({
      done: false,
      push: { done: true, sent: 1 },
      email: { done: false, blocked: "smtp_not_configured" },
    });
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    expect(db.announcement!.emailCursor).toBeNull();
    expect(await deliveryProgress("ann-1")).toMatchObject({ email: { blocked: "smtp_not_configured" } });
  });

  it("sends nothing that was not asked", async () => {
    db.members = [member(1, { optIn: true })];
    db.announcement = announcement();
    expect(await deliverAnnouncement("ann-1")).toMatchObject({ done: true, push: { requested: false }, email: { requested: false } });
    expect(mocks.sendPushToUsers).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });
});
