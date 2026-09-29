import { generateKeyPairSync } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/env", () => ({ env: {} }));

import { fcmMessage, fcmServiceAccount, sendFcm } from "./fcm.server";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const account = {
  project_id: "sahafit-app",
  client_email: "push@sahafit-app.iam.gserviceaccount.com",
  private_key: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Firebase Cloud Messaging", () => {
  it("reads the service account as JSON or base64, and ignores a malformed one", () => {
    const json = JSON.stringify({ ...account, type: "service_account" });
    expect(fcmServiceAccount(json)).toEqual(account);
    expect(fcmServiceAccount(Buffer.from(json).toString("base64"))).toEqual(account);
    expect(fcmServiceAccount("not a key")).toBeNull();
    expect(fcmServiceAccount(JSON.stringify({ project_id: "x" }))).toBeNull();
    expect(fcmServiceAccount(undefined)).toBeNull();
  });

  it("builds a visible notification that opens its page, on the app's channel and icon", () => {
    const payload = { title: "Alerte", body: "Un élève a besoin de toi", url: "/fr/coach/alerts", tag: "alert-9" };
    expect(fcmMessage("token-1", payload)).toEqual({
      message: {
        token: "token-1",
        notification: { title: "Alerte", body: "Un élève a besoin de toi" },
        data: { url: "/fr/coach/alerts", tag: "alert-9" },
        android: {
          priority: "high",
          ttl: "86400s",
          notification: { channel_id: "alerts", icon: "ic_stat_sahafit", color: "#F59E0B", tag: "alert-9" },
        },
        apns: { headers: { "apns-priority": "10", "apns-collapse-id": "alert-9" }, payload: { aps: { sound: "default" } } },
      },
    });
  });

  it("signs in with the service account, sends, and reports a token FCM no longer knows", async () => {
    const calls: string[] = [];
    let send = 200;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        calls.push(url);
        if (url === "https://oauth2.googleapis.com/token") {
          const assertion = new URLSearchParams(String(init.body)).get("assertion") ?? "";
          const claims = JSON.parse(Buffer.from(assertion.split(".")[1], "base64url").toString());
          expect(claims).toMatchObject({ iss: account.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging" });
          return new Response(JSON.stringify({ access_token: "ya29.token", expires_in: 3600 }));
        }
        expect((init.headers as Record<string, string>).Authorization).toBe("Bearer ya29.token");
        const gone = { error: { status: "NOT_FOUND", details: [{ errorCode: "UNREGISTERED" }] } };
        return new Response(JSON.stringify(send === 404 ? gone : {}), { status: send });
      }),
    );
    const payload = { title: "T", body: "B", url: "/" };
    expect(await sendFcm(account, "token-1", payload)).toBe("sent");
    send = 404;
    expect(await sendFcm(account, "token-2", payload)).toBe("gone");
    // The Google token is kept between messages
    expect(calls.filter((url) => url.includes("oauth2")).length).toBe(1);
    expect(calls[1]).toBe("https://fcm.googleapis.com/v1/projects/sahafit-app/messages:send");
  });
});
