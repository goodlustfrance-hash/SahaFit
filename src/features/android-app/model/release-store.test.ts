import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { androidAppendUserAgent } from "../../../../capacitor.config";

/**
 * The store input of the android-release workflow: site (the APK of saha-fit.com) or galaxy (the Galaxy Store build,
 * docs/app-android.md, "Galaxy Store (Samsung)"). A Galaxy Store APK must never reach android/latest.json: the site's
 * members would install it and the Galaxy Store's would be offered the site's updates (Samsung rules 1.1.8, 1.2.8 and
 * 3.2.2). Checked in the workflow's text, and the step "Check the APK's contents" is run on small zip files, with
 * stand-ins for the runner's aapt2, zipalign and readelf.
 */

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const LINES = readFileSync(`${ROOT}.github/workflows/android-release.yml`, "utf8").split("\n");

const indentOf = (line: string) => line.search(/\S/);

/** A YAML block: its first line and the more indented lines after it. */
function blockAt(lines: string[], start: number): string[] {
  const end = lines.findIndex((line, index) => index > start && line.trim() !== "" && indentOf(line) <= indentOf(lines[start]));
  return lines.slice(start, end < 0 ? undefined : end);
}

/** The block of `key` in a block's own mapping (one level below its first line). */
function child(block: string[], key: string): string[] {
  const indent = indentOf(block.find((line, index) => index > 0 && line.trim() !== "") ?? "");
  const at = block.findIndex((line, index) => index > 0 && indentOf(line) === indent && line.trim().startsWith(`${key}:`));
  if (at < 0) throw new Error(`no "${key}" under ${block[0].trim()}`);
  return blockAt(block, at);
}

/** The value of `key` in a block's own mapping, as written. */
const valueOf = (block: string[], key: string) =>
  child(block, key)[0]
    .trim()
    .slice(key.length + 1)
    .trim();

function step(name: string): string[] {
  const start = LINES.findIndex((line) => line.trim() === `- name: ${name}`);
  if (start < 0) throw new Error(`step "${name}" not found`);
  return blockAt(LINES, start);
}

/** The `run: |` script of a step, as GitHub runs it. */
function script(name: string): string {
  const lines = child(step(name), "run").slice(1);
  const indent = Math.min(...lines.filter((line) => line.trim() !== "").map(indentOf));
  return lines.map((line) => line.slice(indent)).join("\n");
}

const hasBash = spawnSync("bash", ["-c", "true"]).status === 0;
// The step's stand-ins are sh scripts found through a Unix PATH
const hasZip = hasBash && process.platform !== "win32" && spawnSync("bash", ["-c", "command -v zip && command -v unzip"]).status === 0;

/** A step's script in bash, as GitHub runs it (bash --noprofile --norc -eo pipefail). */
function run(name: string, env: Record<string, string>) {
  const result = spawnSync("bash", ["--noprofile", "--norc", "-e", "-o", "pipefail", "-c", script(name)], {
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

describe("store of the android-release workflow", () => {
  it("is a choice of site, the default, or galaxy", () => {
    const inputs = child(child(blockAt(LINES, LINES.indexOf("on:")), "workflow_dispatch"), "inputs");
    const store = child(inputs, "store");
    expect(valueOf(store, "type")).toBe("choice");
    expect(
      child(store, "options")
        .slice(1)
        .map((line) => line.trim().replace(/^- /, "")),
    ).toEqual(["site", "galaxy"]);
    expect(valueOf(store, "default")).toBe("site");
  });

  it("publishes on saha-fit.com only the APK of the site", () => {
    for (const name of ["Check the publication secret", "Publish on saha-fit.com"]) {
      expect({ name, if: valueOf(step(name), "if") }).toEqual({ name, if: "${{ inputs.publish && inputs.store == 'site' }}" });
    }
    // The publisher is called by that step only
    const calls = LINES.flatMap((line, index) => (line.includes("publish-android-apk.mjs") ? [index] : []));
    expect(calls).toHaveLength(1);
    expect(step("Publish on saha-fit.com")).toContain(LINES[calls[0]]);
  });

  it("names the Galaxy Store artifact apart and keeps the site's name of docs/app-android.md", () => {
    const site = step("Upload the APK");
    expect(valueOf(site, "if")).toBe("${{ inputs.store == 'site' }}");
    expect(valueOf(child(site, "with"), "name")).toBe("sahafit-android-${{ inputs.version_name }}-${{ github.run_number }}");

    const galaxy = step("Upload the Galaxy Store APK");
    expect(valueOf(galaxy, "if")).toBe("${{ inputs.store == 'galaxy' }}");
    expect(valueOf(child(galaxy, "with"), "name")).toBe("sahafit-galaxy-${{ inputs.version_name }}-${{ github.run_number }}");
    expect(valueOf(step("Name the Galaxy Store APK"), "if")).toBe("${{ inputs.store == 'galaxy' }}");
    expect(script("Name the Galaxy Store APK")).toContain("$RUNNER_TEMP/galaxy/sahafit-galaxy-${VERSION_NAME//[^0-9A-Za-z_-]/_}-$VERSION_CODE.apk");
  });

  it("gives the store to the sync and keeps one version counter for both stores", () => {
    expect(valueOf(child(step("Sync the web assets and plugins"), "env"), "SAHAFIT_ANDROID_STORE")).toBe("${{ inputs.store }}");
    expect(valueOf(child(step("Build the signed APK"), "env"), "SAHAFIT_VERSION_CODE")).toBe("${{ github.run_number }}");
  });

  it.skipIf(!hasBash)("makes the Galaxy Store build from main only, and refuses force_update for it", () => {
    const check = (store: string, ref: string, publish: string, forceUpdate: string) =>
      run("Check the branch", { STORE: store, REF: ref, PUBLISH: publish, FORCE_UPDATE: forceUpdate });
    const main = "refs/heads/main";
    const branch = "refs/heads/claude/work";

    const forced = check("galaxy", main, "true", "true");
    expect({ status: forced.status, refused: forced.output.includes("force_update is for the APK of saha-fit.com") }).toEqual({
      status: 1,
      refused: true,
    });
    for (const publish of ["true", "false"]) {
      const result = check("galaxy", branch, publish, "false");
      expect({ publish, status: result.status, refused: result.output.includes("made from main only") }).toEqual({
        publish,
        status: 1,
        refused: true,
      });
    }
    expect(check("galaxy", main, "true", "false").status).toBe(0);
    expect(check("galaxy", main, "false", "false").status).toBe(0);
    // The site's rules stay
    expect(check("site", branch, "true", "false").status).toBe(1);
    expect(check("site", branch, "false", "false").status).toBe(0);
    expect(check("site", main, "true", "true").status).toBe(0);
    expect(check("play", main, "false", "false").status).toBe(1);
  });

  it.skipIf(!hasBash)("asks for the Firebase secret before a Galaxy Store build", () => {
    expect(valueOf(step("Check the Firebase secret"), "if")).toBe("${{ inputs.store == 'galaxy' }}");
    const missing = run("Check the Firebase secret", { GOOGLE_SERVICES_JSON: "" });
    expect({ status: missing.status, named: missing.output.includes("GOOGLE_SERVICES_JSON secret is missing") }).toEqual({
      status: 1,
      named: true,
    });
    expect(run("Check the Firebase secret", { GOOGLE_SERVICES_JSON: "{}" }).status).toBe(0);
  });
});

describe.skipIf(!hasZip)("step 'Check the APK's contents' of the android-release workflow", () => {
  const work = join(tmpdir(), `sahafit-release-store-${process.pid}`);
  const tools = join(work, "build-tools", "36.0.0");
  const bin = join(work, "bin");
  const executable = (path: string, body: string) => writeFileSync(path, `#!/bin/sh\n${body}\n`, { mode: 0o755 });

  // What each tool prints for a case, given by the case's environment
  beforeAll(() => {
    mkdirSync(tools, { recursive: true });
    mkdirSync(bin, { recursive: true });
    executable(
      join(tools, "aapt2"),
      String.raw`case "$1 $2" in
  "dump permissions") printf "%s\n" "$STUB_PERMISSIONS" ;;
  "dump badging") printf "%s\n" "$STUB_BADGING" ;;
  *) exit 2 ;;
esac`,
    );
    executable(
      join(tools, "zipalign"),
      String.raw`if [ "$STUB_ZIPALIGN" = bad ]; then
  echo "  4096 lib/arm64-v8a/libdatastore_shared_counter.so (BAD - 4096)"
  echo "Verification FAILED"
  exit 1
fi
echo "Verification succesful"`,
    );
    executable(
      join(bin, "readelf"),
      String.raw`echo "  LOAD  0x000000 0x0000000000000000 0x0000000000000000 0x000cbc 0x000cbc R  $STUB_ALIGN"`,
    );
  });
  afterAll(() => rmSync(work, { recursive: true, force: true }));

  const SITE = androidAppendUserAgent({ store: "site", hasFirebase: true });
  const GALAXY = androidAppendUserAgent({ store: "galaxy", hasFirebase: true });
  const PERMISSIONS = ["android.permission.INTERNET", "android.permission.CAMERA", "android.permission.POST_NOTIFICATIONS"];
  const BADGING = [
    "package: name='com.software4u.sahafit' versionCode='12' versionName='1.3.0' platformBuildVersionName='16' platformBuildVersionCode='36'",
    ...PERMISSIONS.map((name) => `uses-permission: name='${name}'`),
    "application-label:'SahaFit'",
    "native-code: 'arm64-v8a' 'armeabi-v7a' 'x86' 'x86_64'",
  ].join("\n");

  type Case = {
    store: "site" | "galaxy";
    userAgent?: string | null;
    abis?: string[];
    permissions?: string[];
    badging?: string;
    zipalign?: "bad";
    align?: string;
  };
  let count = 0;

  /** Builds the APK of a case (a zip with the app's config and native libraries) and runs the step on it. */
  function check({ store, userAgent = store === "galaxy" ? GALAXY : SITE, abis = ["arm64-v8a", "armeabi-v7a"], ...stub }: Case) {
    const dir = join(work, `case-${(count += 1)}`);
    mkdirSync(join(dir, "apk", "assets"), { recursive: true });
    if (userAgent !== null) {
      writeFileSync(
        join(dir, "apk", "assets", "capacitor.config.json"),
        JSON.stringify({ appId: "com.software4u.sahafit", android: { appendUserAgent: userAgent } }),
      );
    }
    writeFileSync(join(dir, "apk", "classes.dex"), "dex");
    for (const abi of abis) {
      mkdirSync(join(dir, "apk", "lib", abi), { recursive: true });
      writeFileSync(join(dir, "apk", "lib", abi, "libdatastore_shared_counter.so"), "elf");
    }
    const apk = join(dir, "app-release.apk");
    expect(spawnSync("zip", ["-q", "-r", apk, "."], { cwd: join(dir, "apk") }).status).toBe(0);
    const summary = join(dir, "summary.md");
    writeFileSync(summary, "");
    const result = run("Check the APK's contents", {
      APK: apk,
      STORE: store,
      BUILD_TOOLS: tools,
      RUNNER_TEMP: dir,
      GITHUB_STEP_SUMMARY: summary,
      PATH: `${bin}:${dirname(process.execPath)}:${process.env.PATH ?? ""}`,
      STUB_PERMISSIONS: [
        "package: com.software4u.sahafit",
        ...(stub.permissions ?? PERMISSIONS).map((name) => `uses-permission: name='${name}'`),
      ].join("\n"),
      STUB_BADGING: stub.badging ?? BADGING,
      STUB_ZIPALIGN: stub.zipalign ?? "",
      STUB_ALIGN: stub.align ?? "0x4000",
    });
    return { ...result, summary: readFileSync(summary, "utf8") };
  }

  it("accepts both builds as capacitor.config.ts makes them, and writes what the APK holds in the summary", () => {
    const galaxy = check({ store: "galaxy" });
    expect({ status: galaxy.status, output: galaxy.output }).toEqual({ status: 0, output: "" });
    expect(galaxy.summary).toContain(`- User agent: \`${GALAXY}\``);
    expect(galaxy.summary).toContain("- `package: name='com.software4u.sahafit' versionCode='12' versionName='1.3.0'`\n");
    expect(galaxy.summary).toContain("- Native ABIs: arm64-v8a armeabi-v7a\n");
    expect(galaxy.summary).toContain("- 16 KB pages: offsets aligned, segments aligned\n");
    expect(galaxy.summary).toContain("- Permissions:\n  - `android.permission.CAMERA`\n  - `android.permission.INTERNET`\n");

    const site = check({ store: "site" });
    expect({ status: site.status, output: site.output }).toEqual({ status: 0, output: "" });
    expect(site.summary).toContain(`- User agent: \`${SITE}\``);
  });

  it("refuses a Galaxy Store build without its marker or push, and a site APK with a store marker", () => {
    const unmarked = check({ store: "galaxy", userAgent: SITE });
    expect({ status: unmarked.status, refused: unmarked.output.includes("has no SahaFitStore/galaxy") }).toEqual({
      status: 1,
      refused: true,
    });
    const noPush = check({ store: "galaxy", userAgent: "SahaFitApp/android SahaFitStore/galaxy" });
    expect({ status: noPush.status, refused: noPush.output.includes("has no SahaFitPush/fcm") }).toEqual({ status: 1, refused: true });
    const marked = check({ store: "site", userAgent: GALAXY });
    expect({ status: marked.status, refused: marked.output.includes("store marker") }).toEqual({ status: 1, refused: true });
    // A token next to the marker's name is not the marker
    expect(check({ store: "galaxy", userAgent: "SahaFitApp/android SahaFitStore/galaxyX SahaFitPush/fcm" }).status).toBe(1);
    for (const store of ["site", "galaxy"] as const) {
      expect(check({ store, userAgent: null }).status).toBe(1);
      expect(check({ store, userAgent: "SahaFitStore/galaxy SahaFitPush/fcm" }).status).toBe(1);
    }
  });

  it("refuses store billing, the permission to install apps and a debuggable APK in both builds", () => {
    for (const store of ["site", "galaxy"] as const) {
      const billing = check({ store, permissions: [...PERMISSIONS, "com.android.vending.BILLING"] });
      expect({ store, status: billing.status, refused: billing.output.includes("com.android.vending.BILLING") }).toEqual({
        store,
        status: 1,
        refused: true,
      });
      const installer = check({ store, permissions: [...PERMISSIONS, "android.permission.REQUEST_INSTALL_PACKAGES"] });
      expect({ store, status: installer.status, refused: installer.output.includes("REQUEST_INSTALL_PACKAGES") }).toEqual({
        store,
        status: 1,
        refused: true,
      });
      const debuggable = check({ store, badging: `${BADGING}\napplication-debuggable` });
      expect({ store, status: debuggable.status, refused: debuggable.output.includes("debuggable") }).toEqual({
        store,
        status: 1,
        refused: true,
      });
    }
    // Every problem is reported before the step stops
    const both = check({ store: "galaxy", userAgent: SITE, permissions: [...PERMISSIONS, "com.android.vending.BILLING"] });
    expect(both.output).toContain("2 problem(s)");
    expect(both.summary).toContain("- Permissions:");
  });

  it("fails a Galaxy Store build without 16 KB pages or 64-bit code, and only warns for the site's APK", () => {
    const cases: Omit<Case, "store">[] = [{ zipalign: "bad" }, { align: "0x1000" }, { align: "2**14" }, { abis: ["armeabi-v7a", "x86"] }];
    for (const stub of cases) {
      const galaxy = check({ store: "galaxy", ...stub });
      expect({ stub, status: galaxy.status, error: galaxy.output.includes("::error::") }).toEqual({ stub, status: 1, error: true });
      const site = check({ store: "site", ...stub });
      const verdict = { status: site.status, warning: site.output.includes("::warning::"), error: site.output.includes("::error::") };
      expect({ stub, ...verdict }).toEqual({ stub, status: 0, warning: true, error: false });
    }
    const unaligned = check({ store: "site", align: "0x1000" });
    expect(unaligned.summary).toContain("segments NOT aligned: lib/arm64-v8a/libdatastore_shared_counter.so\n");
    // 16 KB pages exist on 64-bit phones only: a 32-bit library is not read
    expect(check({ store: "galaxy", abis: ["arm64-v8a"], align: "0x4000" }).status).toBe(0);
    const none = check({ store: "galaxy", abis: [] });
    expect({ status: none.status, abis: none.summary.includes("- Native ABIs: none\n") }).toEqual({ status: 0, abis: true });
    expect(none.summary).toContain("segments no 64-bit library");
  });
});
