import { describe, expect, it } from "vitest";

import {
  AiProviderError,
  describeFailure,
  failureFromStatus,
  mostUsefulFailure,
  providerMessage,
  shouldTryNextProvider,
} from "./ai-provider-error";

describe("failureFromStatus", () => {
  it.each([
    [401, "Incorrect API key provided", "auth"],
    [403, "Forbidden", "auth"],
    [
      400,
      "[{ \"error\": { \"code\": 400, \"message\": \"API key not valid. Please pass a valid API key.\", \"status\": \"INVALID_ARGUMENT\" } }]",
      "auth",
    ],
    [402, "Payment required", "quota"],
    // Gemini words its per-minute limit like this: a passing limit, not an empty account
    [429, "You exceeded your current quota, please check your plan and billing details", "rate_limit"],
    [429, "{\"error\":{\"message\":\"You exceeded your current quota\",\"type\":\"insufficient_quota\",\"code\":\"insufficient_quota\"}}", "quota"],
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

  it("keeps the message of a JSON error, without any key in it", () => {
    const error = failureFromStatus(
      401,
      "{\"error\":{\"message\":\"Incorrect API key provided: sk-proj-abc1********************wxyz. You can find your API key at …\",\"type\":\"invalid_request_error\"}}",
    );
    expect(error.message).toBe("Incorrect API key provided: [clé masquée]. You can find your API key at …");
    expect(providerMessage("AIzaSyD-1234567890abcdef is invalid")).toBe("[clé masquée] is invalid");
    expect(providerMessage("skeleton and skill words stay")).toBe("skeleton and skill words stay");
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

describe("mostUsefulFailure", () => {
  it("tells the member about a passing failure rather than a key refused elsewhere in the list", () => {
    const busy = new AiProviderError("rate_limit", "slow down", 429);
    const refusedKey = new AiProviderError("auth", "invalid", 401);
    expect(mostUsefulFailure([busy, refusedKey])).toBe(busy);
    expect(mostUsefulFailure([refusedKey])).toBe(refusedKey);
    expect(mostUsefulFailure([])).toBeNull();
  });
});
