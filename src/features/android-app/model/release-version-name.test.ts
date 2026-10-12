import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

import { describe, expect, it } from "vitest";

/**
 * The name of a published release, checked where it is chosen: the android-release workflow (step "Check the version
 * name") and scripts/publish-android-apk.mjs refuse "debug", the word of the test builds (isDebugBuild), as
 * parseLatestRelease does (latest-release.test.ts).
 */

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const CERT = "0123456789abcdef".repeat(4);

/** The `run: |` script of a step of a workflow, as GitHub runs it. */
function stepScript(workflow: string, stepName: string): string {
  const lines = readFileSync(`${ROOT}.github/workflows/${workflow}`, "utf8").split("\n");
  const start = lines.findIndex((line) => line.trim() === `- name: ${stepName}`);
  const runAt = lines.findIndex((line, index) => index > start && /^\s+run: \|$/.test(line));
  if (start < 0 || runAt < 0) throw new Error(`step "${stepName}" not found in ${workflow}`);
  const indent = lines[runAt].search(/\S/);
  const body: string[] = [];
  for (const line of lines.slice(runAt + 1)) {
    if (line.trim() !== "" && line.search(/\S/) <= indent) break;
    body.push(line);
  }
  return body.join("\n");
}

const hasBash = spawnSync("bash", ["-c", "true"]).status === 0;

/** The publisher with these arguments, without a store token: it stops before any upload. */
function publish(versionName: string) {
  const result = spawnSync(
    process.execPath,
    ["scripts/publish-android-apk.mjs", "--apk", "app-release.apk", "--version-name", versionName, "--version-code", "12", "--cert-sha256", CERT],
    { cwd: ROOT, encoding: "utf8", env: { ...process.env, BLOB_READ_WRITE_TOKEN: "" } },
  );
  return { status: result.status, error: result.stderr };
}

describe("name of a published Android release", () => {
  it.skipIf(!hasBash)("is refused by the android-release workflow when it contains debug", () => {
    const script = stepScript("android-release.yml", "Check the version name");
    const check = (name: string) => spawnSync("bash", ["-e", "-c", script], { encoding: "utf8", env: { ...process.env, VERSION_NAME: name } });
    for (const name of ["1.3.1-debugfix", "debug-57", "1.0-DEBUG", "Debug"]) {
      const result = check(name);
      expect({ name, status: result.status, refused: result.stdout.includes("must not contain \"debug\"") }).toEqual({ name, status: 1, refused: true });
    }
    for (const name of ["1.3.1", "1.2.0-beta", "2.0.0+7"]) expect({ name, status: check(name).status }).toEqual({ name, status: 0 });
    // The first rule still applies
    expect(check("1.0 beta").status).toBe(1);
  });

  it("is refused by the publisher when it contains debug, before anything is read or uploaded", () => {
    for (const name of ["1.3.1-debugfix", "debug-57", "1.0-DEBUG"]) {
      const result = publish(name);
      expect({ name, status: result.status, refused: result.error.includes("must not contain \"debug\"") }).toEqual({ name, status: 1, refused: true });
    }
    // A good name goes on to the next check (here, the missing token)
    const accepted = publish("1.3.1");
    expect({ status: accepted.status, debug: accepted.error.includes("debug"), token: accepted.error.includes("BLOB_READ_WRITE_TOKEN is not set") }).toEqual({
      status: 1,
      debug: false,
      token: true,
    });
  });
});
