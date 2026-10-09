import { describe, expect, it } from "vitest";

import { NEWS_EMAIL_ANCHOR, newsEmailSettingPath, unsubscribedStatus } from "./news-email";

describe("the news e-mails setting", () => {
  it("leads to the switch on the profile, in the member's language (French otherwise)", () => {
    expect(newsEmailSettingPath("en")).toBe(`/en/profile#${NEWS_EMAIL_ANCHOR}`);
    expect(newsEmailSettingPath("zh-CN")).toBe("/zh-CN/profile#nouveautes");
    expect(newsEmailSettingPath("xx")).toBe("/fr/profile#nouveautes");
    expect(newsEmailSettingPath(null)).toBe("/fr/profile#nouveautes");
  });

  it("says a member was unsubscribed only when the link said so", () => {
    expect(unsubscribedStatus("ok")).toBe("ok");
    expect(unsubscribedStatus("invalid")).toBe("invalid");
    expect(unsubscribedStatus(undefined)).toBe("invalid");
    expect(unsubscribedStatus(["ok", "ok"])).toBe("invalid");
    expect(unsubscribedStatus("OK")).toBe("invalid");
  });
});
