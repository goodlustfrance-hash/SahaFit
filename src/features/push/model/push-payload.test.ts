import { describe, expect, it } from "vitest";

import { base64UrlToBytes, buildPushPayload, isGoneStatus, PUSH_BODY_MAX, pushSubscriptionSchema } from "./push-payload";

describe("push payload", () => {
  it("keeps texts short and on one line", () => {
    const payload = buildPushPayload({ title: " Douleur ·\n Lina ", body: "x".repeat(400), url: "/fr/coach/alerts", tag: "s1" });
    expect(payload.title).toBe("Douleur · Lina");
    expect(payload.body).toHaveLength(PUSH_BODY_MAX);
    expect(payload.body.endsWith("…")).toBe(true);
    expect(payload).toMatchObject({ url: "/fr/coach/alerts", tag: "s1" });
  });

  it("never opens another site", () => {
    expect(buildPushPayload({ title: "t", body: "b", url: "https://evil.example" }).url).toBe("/");
    expect(buildPushPayload({ title: "t", body: "b", url: "//evil.example/x" }).url).toBe("/");
  });

  it("accepts the browser's subscription and refuses a non-https endpoint", () => {
    const keys = { p256dh: "BNc", auth: "tBH" };
    expect(pushSubscriptionSchema.safeParse({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys }).success).toBe(true);
    expect(pushSubscriptionSchema.safeParse({ endpoint: "http://push.example/abc", keys }).success).toBe(false);
    expect(pushSubscriptionSchema.safeParse({ endpoint: "https://push.example/abc", keys: { p256dh: "" } }).success).toBe(false);
  });

  it("drops subscriptions the push service no longer knows", () => {
    expect(isGoneStatus(410)).toBe(true);
    expect(isGoneStatus(404)).toBe(true);
    expect(isGoneStatus(429)).toBe(false);
    expect(isGoneStatus(undefined)).toBe(false);
  });
});

describe("base64UrlToBytes", () => {
  it("decodes the base64url VAPID key, padding included", () => {
    expect([...base64UrlToBytes("AQID")]).toEqual([1, 2, 3]);
    expect([...base64UrlToBytes("-_8")]).toEqual([251, 255]);
    expect(base64UrlToBytes("BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM")).toHaveLength(65);
  });
});
