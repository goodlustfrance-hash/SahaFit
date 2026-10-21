import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getProgramBySlug: vi.fn(), fetch: vi.fn(), drawn: [] as unknown[] }));

// SahaFit's Blob store: abc123xyz.public.blob.vercel-storage.com
vi.mock("@/env", () => ({ env: { BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_abc123xyz_s3cr3t" } }));
vi.mock("@/features/programs/actions/get-program-by-slug.action", () => ({ getProgramBySlug: mocks.getProgramBySlug }));
// The drawing itself is next/og's: the element it is given is kept, to see which pictures it would draw
vi.mock("next/og", () => ({
  ImageResponse: class extends Response {
    constructor(element: unknown, options: { headers: Record<string, string> }) {
      super("png", { headers: options.headers });
      mocks.drawn.push(element);
    }
  },
}));

import { GET } from "./route";

const STORE = "https://abc123xyz.public.blob.vercel-storage.com";
// What the program generator stored before: a photo of the open exercise dataset (rights not established)
const DATASET_COVER = "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/Barbell_Squat/0.jpg";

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

const sources = (node: unknown): string[] => {
  if (Array.isArray(node)) return node.flatMap(sources);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const { type, props } = node as { type: unknown; props: { src?: string; children?: unknown } };
  return [...(type === "img" && props.src ? [props.src] : []), ...sources(props.children)];
};
/** The src of every <img> of the last preview drawn */
const pictures = () => sources(mocks.drawn.at(-1));

const png = (headers: Record<string, string> = {}, size = 4) =>
  new Response(new Uint8Array(size).fill(137), { headers: { "content-type": "image/png", ...headers } });

/** The addresses the preview fetched, the SahaFit logo left out */
const fetched = () =>
  mocks.fetch.mock.calls.map(([address]) => String(address)).filter((address) => !address.endsWith("/sahafit-logo-splash.png"));

describe("GET /api/og/program/[slug]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.drawn.length = 0;
    mocks.fetch.mockImplementation(async () => png());
    vi.stubGlobal("fetch", mocks.fetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fetches a member's or coach's pictures only from SahaFit, with a timeout", async () => {
    mocks.getProgramBySlug.mockResolvedValue(program("c1", `${STORE}/library/cover.jpg`, "/images/coach.png"));
    expect((await preview()).status).toBe(200);
    expect(fetched()).toEqual([expect.stringMatching(/\/images\/coach\.png$/), `${STORE}/library/cover.jpg`]);
    for (const [, init] of mocks.fetch.mock.calls) expect(init).toMatchObject({ signal: expect.any(AbortSignal), redirect: "manual" });

  });

  it("draws SahaFit's own cover in place of a photo of the open exercise dataset, for every program", async () => {
    for (const ownerId of ["c1", null]) {
      vi.clearAllMocks();
      mocks.getProgramBySlug.mockResolvedValue(program(ownerId, DATASET_COVER, "data:image/png;base64,iVBORw0KGgo="));
      await preview();
      expect({ ownerId, fetched: fetched() }).toEqual({ ownerId, fetched: ["https://saha-fit.com/images/programs/sahafit-cover.webp"] });
    }
  });

  it("does not fetch an owner's picture from anywhere else: another Vercel store, another file of the CDN, the network", async () => {
    for (const image of [
      "https://otherstore.public.blob.vercel-storage.com/library/pixel.png",
      "https://cdn.jsdelivr.net/gh/someone/repo@main/exercises/Barbell_Squat/0.jpg",
      "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/../../someone/x.jpg",
      "https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/%2e%2e/x/0.jpg",
      `${DATASET_COVER}?x=1`,
      "http://169.254.169.254/latest/meta-data/",
      "//evil.example/pixel.png",
    ]) {
      vi.clearAllMocks();
      mocks.getProgramBySlug.mockResolvedValue(program("c1", image, image));
      expect((await preview()).status).toBe(200);
      // A cover pointing into the dataset's folder gets SahaFit's own cover, from the site: never the address given
      const elsewhere = fetched().filter((address) => !address.endsWith("/images/programs/sahafit-cover.webp"));
      expect({ image, fetched: elsewhere }).toEqual({ image, fetched: [] });
    }
  });

  it("draws no picture from a redirect to another site, nor from a file over 20 MB, announced or not", async () => {
    const big = 20 * 1024 * 1024 + 1;
    mocks.getProgramBySlug.mockResolvedValue(program("c1", `${STORE}/library/cover.png`, "/images/coach.png"));
    mocks.fetch.mockImplementation(async (address: string) =>
      address.endsWith("/sahafit-logo-splash.png")
        ? png()
        : address.endsWith("/images/coach.png")
          ? new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest/meta-data/" } })
          : png({ "content-length": String(big) }),
    );
    expect((await preview()).status).toBe(200);
    expect(pictures()).toHaveLength(1);
    expect(mocks.fetch.mock.calls.map(([address]) => String(address)).filter((address) => address.includes("169.254"))).toEqual([]);

    // The same oversized file without its length: counted while it arrives
    mocks.fetch.mockImplementation(async (address: string) => (address.includes(STORE) ? png({}, big) : png()));
    await preview();
    expect(pictures()).toHaveLength(2);
    expect(fetched()).toContain(`${STORE}/library/cover.png`);
    expect(pictures().every((src) => src.length < 1000)).toBe(true);
  });

  it("follows one redirect from SahaFit's address to its other one (www), and draws the picture", async () => {
    mocks.getProgramBySlug.mockResolvedValue(program("c1", "/images/pilates/cover.png", "/sahafit-icon.png"));
    mocks.fetch.mockImplementation(async (address: string) =>
      address.startsWith("https://saha-fit.com/")
        ? new Response(null, { status: 308, headers: { location: address.replace("https://saha-fit.com/", "https://www.saha-fit.com/") } })
        : png(),
    );
    await preview();
    expect(pictures()).toHaveLength(3);
    expect(mocks.fetch.mock.calls.map(([address]) => String(address))).toContain("https://www.saha-fit.com/images/pilates/cover.png");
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
