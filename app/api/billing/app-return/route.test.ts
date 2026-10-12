import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";

import { GET } from "./route";

const page = async (query: string) => {
  const response = GET(new NextRequest(`https://saha-fit.com/api/billing/app-return?${query}`));
  return { response, html: await response.text() };
};

describe("the return page of the Android app's Stripe tab", () => {
  it("says the payment went through and opens the app with the checkout's session, in French by default", async () => {
    const { response, html } = await page("kind=checkout&status=success&session_id=cs_test_a1B2");
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(html).toContain("<html lang=\"fr\" dir=\"ltr\">");
    expect(html).toContain("Paiement validé");
    expect(html).toContain("Revenir dans l'app SahaFit".replace("'", "&#39;"));
    expect(html).toContain("href=\"com.software4u.sahafit://auth/billing?kind=checkout&#38;status=success&#38;session_id=cs_test_a1B2\"");
    expect(html).toContain("location.replace(\"com.software4u.sahafit://auth/billing?kind=checkout&status=success&session_id=cs_test_a1B2\")");
  });

  it("speaks the member's language, right to left in Arabic", async () => {
    const { html } = await page("kind=credits&status=cancel&locale=ar");
    expect(html).toContain("<html lang=\"ar\" dir=\"rtl\">");
    expect(html).toContain("تم إلغاء الدفع");
    expect(html).toContain("com.software4u.sahafit://auth/billing?kind=credits&#38;status=cancel");
    const english = await page("kind=portal&locale=en");
    expect(english.html).toContain("Back to SahaFit");
    expect(english.html).toContain("Back to the SahaFit app");
  });

  it("never puts what the query says into the page or the deep link", async () => {
    const { html } = await page(
      `kind=checkout&status=success&session_id=${encodeURIComponent("cs_1\"><script>alert(1)</script>")}&locale=${encodeURIComponent("<b>")}`,
    );
    expect(html).not.toContain("alert(1)");
    expect(html).not.toContain("<b>");
    expect(html).toContain("location.replace(\"com.software4u.sahafit://auth/billing?kind=checkout&status=success\")");

    const unknown = await page(`kind=${encodeURIComponent("https://evil.example")}&next=${encodeURIComponent("https://evil.example")}`);
    expect(unknown.html).not.toContain("evil.example");
    expect(unknown.html).toContain("location.replace(\"com.software4u.sahafit://auth/billing\")");
    expect(unknown.html).toContain("Retour à SahaFit");
  });
});
