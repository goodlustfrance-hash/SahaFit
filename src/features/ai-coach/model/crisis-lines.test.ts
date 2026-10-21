import { describe, expect, it } from "vitest";

import { COUNTRY_NUMBERS, FALLBACK_EMERGENCY, countriesForMember, countryFromHeader, dialable, numbersForCountry } from "./crisis-lines";

// The countries the board asked for: the app's languages and where its members live
const REQUIRED = ["FR", "BE", "CH", "LU", "CA", "MA", "DZ", "TN", "US", "GB", "ES", "PT", "BR", "RU", "CN", "SA", "AE", "EG"];

describe("emergency and crisis numbers", () => {
  it("covers every required country once, with ISO codes", () => {
    const codes = COUNTRY_NUMBERS.map((entry) => entry.country);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) expect(code).toMatch(/^[A-Z]{2}$/);
    for (const code of REQUIRED) expect({ code, listed: codes.includes(code) }).toEqual({ code, listed: true });
  });

  it("gives every country at least one emergency number, and every line a name and a number to dial", () => {
    for (const { country, emergency, crisis } of COUNTRY_NUMBERS) {
      expect({ country, emergency: emergency.length > 0 }).toEqual({ country, emergency: true });
      for (const number of [...emergency, ...crisis.map((line) => line.number)]) {
        // Written as the service writes it (digits and spaces), dialled without the spaces
        expect({ country, number }).toEqual({ country, number: expect.stringMatching(/^\d[\d ]*\d$|^\d$/) });
        expect(dialable(number).length).toBeGreaterThanOrEqual(2);
      }
      for (const line of crisis) expect({ country, name: line.name.trim().length > 0 }).toEqual({ country, name: true });
    }
  });

  it("keeps France's 15, 112 and 3114, and the 988 lines of the United States and Canada", () => {
    expect(numbersForCountry("FR")).toMatchObject({ emergency: ["15", "112"], crisis: [{ number: "3114" }] });
    expect(numbersForCountry("US")).toMatchObject({ emergency: ["911"], crisis: [{ number: "988" }] });
    expect(numbersForCountry("CA")).toMatchObject({ emergency: ["911"], crisis: [{ number: "988" }] });
    expect(FALLBACK_EMERGENCY).toBe("112");
  });

  it("reads the country of the request, and nothing that is not a country", () => {
    expect(countryFromHeader("fr")).toBe("FR");
    expect(countryFromHeader(" MA ")).toBe("MA");
    for (const value of [null, undefined, "", "XX", "T1", "FRA", "F"]) expect(countryFromHeader(value)).toBeNull();
    expect(numbersForCountry("DE")).toBeNull();
    expect(numbersForCountry(null)).toBeNull();
  });

  it("lists the member's country first, then all the others", () => {
    const list = countriesForMember("MA");
    expect(list[0].country).toBe("MA");
    expect(list).toHaveLength(COUNTRY_NUMBERS.length);
    expect(countriesForMember("DE").map((entry) => entry.country)).toEqual(COUNTRY_NUMBERS.map((entry) => entry.country));
  });

  it("dials the digits only", () => {
    expect(dialable("0800 32 123")).toBe("080032123");
    expect(dialable("116 123")).toBe("116123");
  });
});
