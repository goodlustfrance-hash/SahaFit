import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getProgramBySlug: vi.fn(), fetch: vi.fn() }));

// SahaFit's Blob store: abc123xyz.public.blob.vercel-storage.com
vi.mock("@/env", () => ({ env: { BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_abc123xyz_s3cr3t" } }));
vi.mock("@/features/programs/actions/get-program-by-slug.action", () => ({ getProgramBySlug: mocks.getProgramBySlug }));
// The drawing itself is next/og's: only the headers it is given matter here
vi.mock("next/og", () => ({
  ImageResponse: class extends Response {
    constructor(_element: unknown, options: { headers: Record<string, string> }) {
      super("png", { headers: options.headers });
    }
  },
}));

import { GET } from "./route";

const STORE = "https://abc123xyz.public.blob.vercel-storage.com";
const GENERATOR_COVER = "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/Barbell_Squat/0.jpg";

const program = (ownerId: string | null, image: string, coachImage: string) => ({
  ownerId,
  slug: "force",
  title: "Force",
  titleEn: "Strength",
  image,
  coaches: [{ name: "Karim", image: coachImage }],
});

const preview = () =>
  GET(new Request("https://saha-fit.com/api/og/program/force?locale=fr"), { params: Promise.resolve({ slug: "force" }) });

/** The addresses the preview fetched, the SahaFit logo left out */
const fetched = () =>
  mocks.fetch.mock.calls.map(([address]) => address as string).filter((address) => !address.endsWith("/sahafit-logo-splash.png"));

describe("GET /api/og/program/[slug]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetch.mockImplementation(
      async () => new Response(new Uint8Array([137, 80, 78, 71]), { headers: { "content-type": "image/png" } }),
    );
    vi.stubGlobal("fetch", mocks.fetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fetches a member's or coach's pictures only from SahaFit and the generator's covers, with a timeout", async () => {
    mocks.getProgramBySlug.mockResolvedValue(program("c1", `${STORE}/library/cover.jpg`, "/images/coach.png"));
    expect((await preview()).status).toBe(200);
    expect(fetched()).toEqual([expect.stringMatching(/\/images\/coach\.png$/), `${STORE}/library/cover.jpg`]);
    for (const [, init] of mocks.fetch.mock.calls) expect(init).toMatchObject({ signal: expect.any(AbortSignal), redirect: "manual" });

    vi.clearAllMocks();
    mocks.getProgramBySlug.mockResolvedValue(program("c1", GENERATOR_COVER, "data:image/png;base64,iVBORw0KGgo="));
    await preview();
    expect(fetched()).toEqual([GENERATOR_COVER]);
  });

  it("does not fetch an owner's picture from anywhere else: another Vercel store, another file of the CDN, the network", async () => {
    for (const image of [
      "https://otherstore.public.blob.vercel-storage.com/library/pixel.png",
      "https://cdn.jsdelivr.net/gh/someone/repo@main/exercises/Barbell_Squat/0.jpg",
      "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/../../someone/x.jpg",
      "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/%2e%2e/x/0.jpg",
      `${GENERATOR_COVER}?x=1`,
      "http://169.254.169.254/latest/meta-data/",
      "//evil.example/pixel.png",
    ]) {
      vi.clearAllMocks();
      mocks.getProgramBySlug.mockResolvedValue(program("c1", image, image));
      expect((await preview()).status).toBe(200);
      expect({ image, fetched: fetched() }).toEqual({ image, fetched: [] });
    }
  });

  it("draws no picture from a redirect answer or a file over 5 MB", async () => {
    mocks.getProgramBySlug.mockResolvedValue(program("c1", `${STORE}/library/cover.png`, "/images/coach.png"));
    mocks.fetch.mockImplementation(async (address: string) =>
      address.endsWith("/sahafit-logo-splash.png")
        ? new Response(new Uint8Array([137, 80, 78, 71]), { headers: { "content-type": "image/png" } })
        : address.endsWith("/images/coach.png")
          ? new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } })
          : new Response(new Uint8Array([137, 80, 78, 71]), { headers: { "content-type": "image/png", "content-length": String(6 * 1024 * 1024) } }),
    );
    const response = await preview();
    expect(response.status).toBe(200);
    expect(fetched()).toHaveLength(2);
    expect(mocks.fetch.mock.calls.filter(([address]) => (address as string).includes("169.254"))).toEqual([]);
  });

  it("fetches a catalogue program's pictures wherever an administrator put them, as before", async () => {
    mocks.getProgramBySlug.mockResolvedValue(program(null, "https://media.example/cover.jpg", "https://media.example/coach.jpg"));
    await preview();
    expect(fetched()).toEqual(["https://media.example/coach.jpg", "https://media.example/cover.jpg"]);
  });

  it("is cached briefly, and is not found once the coach is banned (getProgramBySlug's filter)", async () => {
    mocks.getProgramBySlug.mockResolvedValue(program("c1", "", ""));
    expect((await preview()).headers.get("cache-control")).toBe("public, max-age=600, s-maxage=600, stale-while-revalidate=300");

    mocks.getProgramBySlug.mockResolvedValue(null);
    expect((await preview()).status).toBe(404);
  });
});
