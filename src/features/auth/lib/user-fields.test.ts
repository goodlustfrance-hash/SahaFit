import { beforeEach, describe, expect, it } from "vitest";
import { admin } from "better-auth/plugins";
import { memoryAdapter } from "better-auth/adapters/memory";
import { betterAuth } from "better-auth";

import { USER_ADDITIONAL_FIELDS } from "./user-fields";

const SITE = "https://saha-fit.com";

describe("the member fields of better-auth's update-user", () => {
  type Row = Record<string, unknown>;
  let db: { user: Row[]; session: Row[]; account: Row[]; verification: Row[] };

  /** Lina's account on a better-auth with these fields, and update-user sent with her session cookie as the site does. */
  async function signedIn(additionalFields: Record<string, { type: "string"; required?: boolean }> = USER_ADDITIONAL_FIELDS) {
    const auth = betterAuth({
      secret: "test-secret-for-the-user-fields-0123456789",
      baseURL: SITE,
      database: memoryAdapter(db),
      plugins: [admin()],
      user: { additionalFields },
      emailAndPassword: { enabled: true },
      logger: { disabled: true },
      telemetry: { enabled: false },
    });
    const { headers } = await auth.api.signUpEmail({
      body: { email: "lina@test.fr", password: "Password123!", name: "Lina B", firstName: "Lina", lastName: "B" },
      returnHeaders: true,
    });
    const cookie = headers
      .getSetCookie()
      .map((line) => line.split(";")[0])
      .join("; ");
    return async (body: Record<string, unknown>) => {
      const response = await auth.handler(
        new Request(`${SITE}/api/auth/update-user`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: SITE, cookie },
          body: JSON.stringify(body),
        }),
      );
      return { status: response.status, code: ((await response.json()) as { code?: string }).code, user: db.user[0] };
    };
  }

  beforeEach(() => {
    db = { user: [], session: [], account: [], verification: [] };
  });

  it("never changes the e-mail address, not even to an empty one", async () => {
    const update = await signedIn();
    expect(await update({ email: "" })).toMatchObject({ status: 400, user: { email: "lina@test.fr" } });
    expect(await update({ email: "", firstName: "Zoe" })).toMatchObject({ status: 200, user: { email: "lina@test.fr", firstName: "Zoe" } });
    expect(await update({ email: "other@test.fr", lastName: "K" })).toMatchObject({
      status: 400,
      code: "EMAIL_CAN_NOT_BE_UPDATED",
      user: { email: "lina@test.fr", lastName: "B" },
    });
  });

  it("still changes the name, first and last name (the Apple sign-in sends them), and never the role", async () => {
    const update = await signedIn();
    expect(await update({ name: "Zoe K", firstName: "Zoe", lastName: "K" })).toMatchObject({
      status: 200,
      user: { email: "lina@test.fr", name: "Zoe K", firstName: "Zoe", lastName: "K" },
    });
    expect(await update({ role: "admin" })).toMatchObject({ status: 400, user: { role: "user" } });
  });

  it("emptied the address while it was declared as an additional field (the configuration before)", async () => {
    const update = await signedIn({ email: { type: "string" }, name: { type: "string" }, ...USER_ADDITIONAL_FIELDS });
    expect(await update({ email: "" })).toMatchObject({ status: 200, user: { email: "" } });
  });
});
