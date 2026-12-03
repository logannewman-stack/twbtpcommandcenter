import { describe, expect, it } from "vitest";
import { parseAdminEmails } from "@/lib/env";

describe("parseAdminEmails", () => {
  it("makes the first plain email Leah and names the rest from their email", () => {
    expect(parseAdminEmails("Leah@Example.com, sam.lee@example.org")).toEqual([
      { email: "leah@example.com", firstName: "Leah", lastName: "Roling" },
      { email: "sam.lee@example.org", firstName: "Sam", lastName: "" },
    ]);
  });

  it("uses a name written before the email", () => {
    expect(parseAdminEmails("leah@example.com, Logan Newman <logan@example.org>")[1]).toEqual({
      email: "logan@example.org",
      firstName: "Logan",
      lastName: "Newman",
    });
  });

  it("skips blanks, duplicates and anything that is not an email", () => {
    expect(parseAdminEmails(" , leah@example.com,, LEAH@example.com, not an email").map((a) => a.email)).toEqual(["leah@example.com"]);
    expect(parseAdminEmails(undefined)).toEqual([]);
  });
});
