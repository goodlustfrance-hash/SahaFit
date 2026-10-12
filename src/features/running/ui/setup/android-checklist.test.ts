import { describe, expect, it } from "vitest";

import { ANDROID_CHECKLIST_KEY, readChecklistAcknowledged, writeChecklistAcknowledged } from "./android-checklist";

const memoryStorage = () => {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
};

describe("Chrome checklist acknowledgement", () => {
  it("is remembered on this device once acknowledged", () => {
    const storage = memoryStorage();
    expect(readChecklistAcknowledged(() => storage)).toBe(false);
    writeChecklistAcknowledged(() => storage);
    expect(storage.values.get(ANDROID_CHECKLIST_KEY)).toBe("1");
    expect(readChecklistAcknowledged(() => storage)).toBe(true);
  });

  it("shows the card again when the storage fails or is missing, never an error", () => {
    const failing = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(readChecklistAcknowledged(() => failing)).toBe(false);
    expect(() => writeChecklistAcknowledged(() => failing)).not.toThrow();
    expect(readChecklistAcknowledged(() => null)).toBe(false);
    expect(
      readChecklistAcknowledged(() => {
        throw new Error("blocked");
      }),
    ).toBe(false);
  });
});
