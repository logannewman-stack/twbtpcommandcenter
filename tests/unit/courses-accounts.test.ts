import { describe, expect, it } from "vitest";
import { phaseFor } from "@/lib/lifecycle";
import { hashPassword, verifyPassword } from "@/lib/password";
import { passwordProblem } from "@/lib/password-rules";
import { parsePeopleLines } from "@/lib/people-lines";
import { videoEmbed, videoLinkProblem } from "@/lib/video";

describe("passwords", () => {
  it("are stored as a salted hash that checks out", async () => {
    const hash = await hashPassword("quiet mornings 2027");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(hash).not.toContain("quiet mornings");
    expect(await verifyPassword("quiet mornings 2027", hash)).toBe(true);
    expect(await verifyPassword("quiet mornings 2028", hash)).toBe(false);
    expect(await verifyPassword("anything", null)).toBe(false);
  });

  it("never hash the same way twice", async () => {
    expect(await hashPassword("same words here")).not.toBe(await hashPassword("same words here"));
  });

  it("must be a real password", () => {
    expect(passwordProblem("short")).toMatch(/at least/);
    expect(passwordProblem("password123")).toBeTruthy();
    expect(passwordProblem("aaaaaaaaaa")).toBeTruthy();
    expect(passwordProblem("kelly@example.com", "kelly@example.com")).toBeTruthy();
    expect(passwordProblem("calm mornings in iowa")).toBeNull();
  });
});

describe("course clients", () => {
  it("can always open their courses (no Lounge calendar applies)", () => {
    expect(phaseFor({ role: "client", status: "active" }, new Date("2029-06-01T12:00:00Z"))).toBe("open");
  });
});

describe("video links", () => {
  it("reads YouTube links in their usual shapes", () => {
    for (const url of [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "https://youtu.be/dQw4w9WgXcQ",
      "https://youtube.com/shorts/dQw4w9WgXcQ",
      "https://www.youtube.com/embed/dQw4w9WgXcQ",
      "https://m.youtube.com/watch?v=dQw4w9WgXcQ&feature=share",
    ]) {
      expect(videoEmbed(url)?.src, url).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?/);
    }
    expect(videoEmbed("https://youtu.be/dQw4w9WgXcQ?t=90")?.src).toContain("start=90");
  });

  it("keeps a private Vimeo link's key", () => {
    expect(videoEmbed("https://vimeo.com/76979871")?.src).toBe("https://player.vimeo.com/video/76979871?dnt=1");
    expect(videoEmbed("https://vimeo.com/76979871/abc123def4")?.src).toBe("https://player.vimeo.com/video/76979871?dnt=1&h=abc123def4");
    expect(videoEmbed("https://player.vimeo.com/video/76979871?h=abc123def4")?.src).toContain("h=abc123def4");
  });

  it("reads Loom and Wistia", () => {
    expect(videoEmbed("https://www.loom.com/share/0123456789abcdef0123456789abcdef")?.src).toBe(
      "https://www.loom.com/embed/0123456789abcdef0123456789abcdef",
    );
    expect(videoEmbed("https://acme.wistia.com/medias/abc123xyz9")?.src).toBe("https://fast.wistia.net/embed/iframe/abc123xyz9");
  });

  it("turns down anything else, kindly", () => {
    expect(videoEmbed("https://example.com/video.mp4")).toBeNull();
    expect(videoEmbed("javascript:alert(1)")).toBeNull();
    expect(videoEmbed("not a link")).toBeNull();
    expect(videoLinkProblem("")).toBeNull();
    expect(videoLinkProblem("https://example.com/x")).toMatch(/YouTube, Vimeo, Loom or Wistia/);
  });
});

describe("adding several people at once", () => {
  it("reads the ways people write a list", () => {
    const { people, problems } = parsePeopleLines(
      [
        "Kelly Hart, kelly@example.com",
        "Dr. Ana Ruiz <Ana.Ruiz@Example.org>",
        "sam.lee@example.org",
        "Jo\tMarch\tjo@example.org",
        "kelly@example.com, Kelly Hart",
        "",
        "Just a name",
      ].join("\n"),
    );
    expect(people).toEqual([
      { honorific: "", firstName: "Kelly", lastName: "Hart", email: "kelly@example.com", line: "Kelly Hart, kelly@example.com" },
      { honorific: "Dr.", firstName: "Ana", lastName: "Ruiz", email: "ana.ruiz@example.org", line: "Dr. Ana Ruiz <Ana.Ruiz@Example.org>" },
      { honorific: "", firstName: "Sam", lastName: "Lee", email: "sam.lee@example.org", line: "sam.lee@example.org" },
      { honorific: "", firstName: "Jo", lastName: "March", email: "jo@example.org", line: "Jo\tMarch\tjo@example.org" },
    ]);
    expect(problems).toEqual(["Just a name"]);
  });
});
