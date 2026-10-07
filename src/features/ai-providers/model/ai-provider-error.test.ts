import { describe, expect, it } from "vitest";

import { AiProviderError, describeFailure, failureFromStatus, shouldTryNextProvider } from "./ai-provider-error";

describe("failureFromStatus", () => {
  it.each([
    [401, "Incorrect API key provided", "auth"],
    [403, "Forbidden", "auth"],
    [402, "Payment required", "quota"],
    [429, "You exceeded your current quota, please check your plan and billing details", "quota"],
    [400, "Your credit balance is too low to access the Anthropic API", "quota"],
    [429, "Rate limit reached for requests", "rate_limit"],
    [404, "Not found", "model"],
    [400, "The model `gpt-9` does not exist", "model"],
    [400, "Invalid value for 'temperature'", "bad_request"],
    [422, "Unprocessable", "bad_request"],
    [500, "Internal error", "unavailable"],
    [503, "Overloaded", "unavailable"],
  ])("%i %s → %s", (status, body, reason) => {
    const error = failureFromStatus(status, body);
    expect(error.reason).toBe(reason);
    expect(error.status).toBe(status);
  });

  it("keeps only the start of a long error text", () => {
    expect(failureFromStatus(500, "x".repeat(2000)).message).toHaveLength(300);
  });
});

describe("shouldTryNextProvider", () => {
  it("moves on for everything but a refusal and a request the member stopped", () => {
    for (const reason of ["auth", "quota", "rate_limit", "model", "bad_request", "unavailable", "bad_output"] as const) {
      expect(shouldTryNextProvider(new AiProviderError(reason, ""))).toBe(true);
    }
    expect(shouldTryNextProvider(new AiProviderError("refused", ""))).toBe(false);
    expect(shouldTryNextProvider(new AiProviderError("aborted", ""))).toBe(false);
  });
});

describe("describeFailure", () => {
  it("explains the failure to the admin with the status", () => {
    expect(describeFailure(new AiProviderError("auth", "invalid x-api-key", 401))).toBe(
      "Clé refusée (401). Vérifiez qu'elle est complète et active. Détail : invalid x-api-key",
    );
    expect(describeFailure(new AiProviderError("aborted", "Stopped"))).toBe("Requête interrompue.");
  });
});
