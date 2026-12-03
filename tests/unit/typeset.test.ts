import { describe, expect, it } from "vitest";
import { curly } from "@/lib/typeset";

describe("curly", () => {
  it("sets apostrophes", () => {
    expect(curly("Welcome to The Owners' Lounge.")).toBe("Welcome to The Owners’ Lounge.");
    expect(curly("I'm so glad you're here.")).toBe("I’m so glad you’re here.");
    expect(curly("back in the '90s")).toBe("back in the ’90s");
  });

  it("sets single and double quotes in pairs", () => {
    expect(curly(`She said "yes" today.`)).toBe("She said “yes” today.");
    expect(curly(`"Start here."`)).toBe("“Start here.”");
    expect(curly(`a 'quiet' week`)).toBe("a ‘quiet’ week");
    expect(curly(`("Here")`)).toBe("(“Here”)");
  });

  it("leaves text without quotes alone", () => {
    expect(curly("Nothing here is due.")).toBe("Nothing here is due.");
  });
});
