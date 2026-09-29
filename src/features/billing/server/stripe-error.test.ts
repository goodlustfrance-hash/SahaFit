import { describe, expect, it } from "vitest";
import Stripe from "stripe";

import { describeStripeError } from "./stripe-error";

describe("describeStripeError", () => {
  it("names the missing permission of a restricted key and masks the key", () => {
    const error = new Stripe.errors.StripePermissionError({
      message:
        "Permission denied. The provided key 'rk_test_...lsja' does not have the required permissions for this endpoint on account " +
        "'acct_1'. Enabling Products Write ('product_write') permissions on this key would allow this request to continue.",
      statusCode: 403,
      requestId: "req_42",
    });
    const text = describeStripeError(error);
    expect(text).toContain("(product_write)");
    expect(text).toContain("Customer portal");
    expect(text).toContain("req_42");
    expect(text).not.toContain("rk_test_");
  });

  it("tells a refused key apart from a refused request", () => {
    expect(describeStripeError(new Stripe.errors.StripeAuthenticationError({ message: "Invalid API Key provided: sk_test_***1234", statusCode: 401 }))).toMatch(
      /révoquée ou mal copiée/
    );
    const invalid = new Stripe.errors.StripeInvalidRequestError({ message: "Invalid URL: default_return_url", statusCode: 400, requestId: "req_7" });
    expect(describeStripeError(invalid)).toBe("Stripe : Invalid URL: default_return_url (requête req_7)");
  });

  it("leaves the other errors alone", () => {
    expect(describeStripeError(new Error("database down"))).toBeNull();
    expect(describeStripeError(null)).toBeNull();
  });
});
