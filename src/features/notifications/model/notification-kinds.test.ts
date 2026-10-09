import { describe, expect, it } from "vitest";

import {
  ADMIN_NOTIFICATION_KINDS,
  isNotificationKind,
  NOTIFICATION_DATA_SCHEMAS,
  NOTIFICATION_KINDS,
  notificationHref,
  parseNotificationData,
  personName,
} from "./notification-kinds";

describe("notification kinds", () => {
  it("lists the six kinds of the Prisma enum, two of them for the admins", () => {
    expect(NOTIFICATION_KINDS).toEqual([
      "program_invited",
      "program_added",
      "program_accepted",
      "program_declined",
      "program_reported",
      "coach_blocked",
    ]);
    expect(ADMIN_NOTIFICATION_KINDS).toEqual(["program_reported", "coach_blocked"]);
    expect(isNotificationKind("coach_blocked")).toBe(true);
    expect(isNotificationKind("toString")).toBe(false);
    expect(isNotificationKind(42)).toBe(false);
  });

  it("keeps names and titles on one line, cut to their length", () => {
    const data = parseNotificationData("program_invited", {
      coachName: "  Karim \n B  ",
      programTitle: "x".repeat(300),
      programSlug: "force-4",
    });
    expect(data).toEqual({ coachName: "Karim B", programTitle: "x".repeat(120), programSlug: "force-4" });
  });

  it("refuses data that misses a field or has an empty name", () => {
    expect(parseNotificationData("program_accepted", { memberName: "Lina", programTitle: "Force" })).toBeNull();
    expect(parseNotificationData("coach_blocked", { memberName: "   ", coachName: "Karim", coachId: "c1" })).toBeNull();
    expect(parseNotificationData("program_added", null)).toBeNull();
  });

  it("keeps a report's reason when there is one, and drops an empty one", () => {
    const base = { memberName: "Lina", programTitle: "Force", coachName: "Karim", coachId: "c1" };
    expect(parseNotificationData("program_reported", { ...base, reason: "  Propos\ninsultants " })?.reason).toBe("Propos\ninsultants");
    expect(parseNotificationData("program_reported", { ...base, reason: "   " })).toEqual(base);
    expect(parseNotificationData("program_reported", base)).toEqual(base);
  });

  it("leads the members and coaches to the program, the admins to the coach's admin page", () => {
    const program = { coachName: "Karim", programTitle: "Force", programSlug: "force 4" };
    expect(notificationHref("program_invited", program)).toBe("/programs/force%204");
    expect(notificationHref("program_added", program)).toBe("/programs/force%204");
    expect(notificationHref("program_declined", { memberName: "Lina", programTitle: "Force", programSlug: "force-4" })).toBe(
      "/programs/force-4",
    );
    expect(notificationHref("coach_blocked", { memberName: "Lina", coachName: "Karim", coachId: "c1" })).toBe("/admin/users/c1");
    expect(notificationHref("program_reported", { memberName: "Lina", programTitle: "Force", coachName: "Karim", coachId: "c/1" })).toBe(
      "/admin/users/c%2F1",
    );
  });

  it("has a schema for every kind", () => {
    for (const kind of NOTIFICATION_KINDS) expect(NOTIFICATION_DATA_SCHEMAS[kind]).toBeDefined();
  });
});

describe("personName", () => {
  it("prefers first and last name, then the name, then the e-mail", () => {
    expect(personName({ firstName: "Lina", lastName: "B", name: "lina", email: "l@x.test" })).toBe("Lina B");
    expect(personName({ firstName: "", lastName: "", name: "lina", email: "l@x.test" })).toBe("lina");
    expect(personName({ firstName: null, lastName: null, name: " ", email: "l@x.test" })).toBe("l@x.test");
  });
});
