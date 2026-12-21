import { describe, expect, it } from "vitest";
import { deliveryFrom, isSettled, isTrouble } from "@/lib/email/delivery";
import { invitationEmail } from "@/lib/email/templates";
import {
  checkPeople,
  describePeopleCheck,
  doublesLine,
  findDoubles,
  invitationLine,
  inviteState,
  lettersApart,
  pairKey,
  pairKind,
  type PersonRow,
} from "@/lib/setup/people-check";

// Every name and address here is made up.
let n = 0;
const person = (first: string, last: string, email: string, more: Partial<PersonRow> = {}): PersonRow => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
  role: "member",
  status: "invited",
  created_at: new Date("2026-12-17T15:00:00Z"),
  invited_at: null,
  first_name: first,
  last_name: last,
  email,
  has_password: false,
  has_scores: false,
  invite_failed: null,
  invite_delivery: null,
  ...more,
});

describe("where an invitation stands", () => {
  it("reads Resend's last word on an email", () => {
    expect(deliveryFrom("delivered")).toBe("delivered");
    expect(deliveryFrom("opened")).toBe("delivered");
    expect(deliveryFrom("clicked")).toBe("delivered");
    expect(deliveryFrom("bounced")).toBe("bounced");
    expect(deliveryFrom("suppressed")).toBe("bounced");
    expect(deliveryFrom("complained")).toBe("complained");
    expect(deliveryFrom("failed")).toBe("failed");
    expect(deliveryFrom("sent")).toBe("on_its_way");
    expect(deliveryFrom("delivery_delayed")).toBe("on_its_way");
    expect(deliveryFrom(undefined)).toBe("on_its_way");
    expect(isSettled("delivered")).toBe(true);
    expect(isSettled("on_its_way")).toBe(false);
    expect(isTrouble("bounced")).toBe(true);
    expect(isTrouble("delivered")).toBe(false);
  });

  it("puts each woman in one state, and coming in wins over everything", () => {
    expect(inviteState({ has_password: true, invited_at: null, invite_failed: true, invite_delivery: "bounced" })).toBe("came_in");
    expect(inviteState({ has_password: false, invited_at: null, invite_failed: null, invite_delivery: null })).toBe("not_invited");
    expect(inviteState({ has_password: false, invited_at: new Date(), invite_failed: null, invite_delivery: null })).toBe("link_by_hand");
    expect(inviteState({ has_password: false, invited_at: new Date(), invite_failed: false, invite_delivery: null })).toBe("on_its_way");
    expect(inviteState({ has_password: false, invited_at: new Date(), invite_failed: false, invite_delivery: "delivered" })).toBe("delivered");
    expect(inviteState({ has_password: false, invited_at: new Date(), invite_failed: false, invite_delivery: "bounced" })).toBe("not_reached");
    expect(inviteState({ has_password: false, invited_at: null, invite_failed: true, invite_delivery: null })).toBe("send_failed");
  });

  it("says in counts who has come in, who is waiting and who was not reached", () => {
    const rows = [
      person("Ana", "Ruiz", "ana@example.com", { has_password: true, invited_at: new Date(), invite_failed: false, invite_delivery: "delivered" }),
      person("Bea", "Stone", "bea@example.com", { invited_at: new Date(), invite_failed: false, invite_delivery: "delivered" }),
      person("Cara", "Lane", "cara@example.com", { invited_at: new Date(), invite_failed: false }),
      person("Dee", "Park", "dee@example.com", { role: "client" }),
    ];
    const c = checkPeople(rows);
    expect(c).toMatchObject({ lounge: 3, outside: 1, paused: 0 });
    const line = invitationLine(c);
    expect(line.ok).toBe(true);
    expect(line.detail).toBe(
      "4 people in all (3 in the Lounge, 1 outside it). 1 has come in. 2 have an invitation waiting (1 delivered to the inbox, 1 sent and not confirmed yet). 1 not invited yet.",
    );
    expect(doublesLine(c)).toEqual({ ok: true, detail: "Nobody is in twice." });

    const bounced = checkPeople([...rows, person("Ella", "Moss", "ella@example.com", { invited_at: new Date(), invite_failed: false, invite_delivery: "bounced" })]);
    expect(invitationLine(bounced).ok).toBe(false);
    expect(invitationLine(bounced).detail).toContain("1 invitation did not reach an inbox (1 bounced or refused, 0 never left).");
  });

  it("leaves a paused person out of the counts", () => {
    const c = checkPeople([person("Ana", "Ruiz", "ana@example.com"), person("Bea", "Stone", "bea@example.com", { status: "paused" })]);
    expect(c).toMatchObject({ lounge: 1, paused: 1 });
  });
});

describe("someone in twice", () => {
  it("sees the same first and last name under two emails, however the name is typed", () => {
    const a = person("Cara", "Van Lane", "cara@example.com");
    const b = person("cara", "VanLane", "cara.lane@example.org");
    expect(pairKind(a, b)).toBe("same_name");
    expect(findDoubles([a, b, person("Dee", "Park", "dee@example.com")])).toEqual([{ kind: "same_name", ids: [a.id, b.id] }]);
  });

  it("sees a whole name typed into the first name box", () => {
    expect(pairKind(person("Cara Lane", "", "cara@example.com"), person("Cara", "Lane", "c.lane@example.org"))).toBe("same_name");
  });

  it("sees the same name before the @ at two places", () => {
    expect(pairKind(person("Bea", "Stone", "bea.stone@example.com"), person("Bea", "", "beastone@example.org"))).toBe("same_address_name");
  });

  it("sees a nickname or a last name a letter or two apart as worth a look", () => {
    expect(pairKind(person("Jo", "Marsh", "jo@example.com"), person("Josephine", "Marsh", "j.marsh@example.org"))).toBeNull(); // two letters is too short to go on
    expect(pairKind(person("Bea", "Stone", "bea@example.com"), person("Beatrice", "Stone", "b@example.org"))).toBe("close_name");
    expect(pairKind(person("Ana", "Ruiz", "ana@example.com"), person("Ana", "Ruis", "ana2@example.org"))).toBe("close_name");
    expect(pairKind(person("Ana", "Whitfield", "ana@example.com"), person("Ana", "Whitfeild", "ana2@example.org"))).toBe("close_name");
    expect(lettersApart("whitfield", "whitfeild")).toBe(2);
    expect(pairKind(person("Ana", "Schmidt", "ana@example.com"), person("Ana", "Smith", "ana2@example.org"))).toBeNull();
    expect(lettersApart("stone", "stone")).toBe(0);
  });

  it("never calls two women who only share a first name a double", () => {
    const a = person("Cara", "Lane", "cara@example.com");
    const b = person("Cara", "Whitfield", "cara.w@example.org");
    expect(pairKind(a, b)).toBeNull();
    const c = checkPeople([a, b]);
    expect(c.doubles).toHaveLength(0);
    expect(c.sharedFirst).toBe(1);
  });

  it("leaves alone a pair Leah has said are two different women", () => {
    const a = person("Ana", "Ruiz", "ana@example.com");
    const b = person("Ana", "Ruiz", "ana.ruiz@example.org");
    expect(findDoubles([a, b], new Set([pairKey(b.id, a.id)]))).toEqual([]);
  });

  it("describes each double for the deploy log without a name or an address", () => {
    const a = person("Ana", "Ruiz", "ana@example.com", { has_scores: true });
    const b = person("Ana", "Ruiz", "ana.ruiz@example.org", { role: "client", has_password: true, created_at: new Date("2026-12-21T15:00:00Z") });
    const c = checkPeople([a, b]);
    const lines = describePeopleCheck(c);
    expect(doublesLine(c)).toEqual({ ok: false, detail: "1 person looks to be in twice (2 records). Open People and invitations to bring each pair together." });
    expect(lines).toContain(
      "People check. Double 1 (same first and last name, emails at different places): A: in the Lounge, added 2026-12-17, not invited, has scores; B: outside the Lounge, added 2026-12-21, came in, no scores.",
    );
    const all = lines.join("\n");
    expect(all).not.toMatch(/ana|ruiz|example/i);
  });
});

describe("the invitation to the Lounge", () => {
  const mail = invitationEmail({ firstName: "Ana", email: "ana@example.com", link: "https://example.com/lounge/auth/welcome?token=t", needsAssessment: true, assessmentUrl: "https://example.com/assessment" });

  it("asks her to take the Capacity Assessment as soon as she can, with the link", () => {
    const sentence = "As soon as you can, please take your Personal Capacity Assessment if you haven't already, so that I can prepare your Blueprint for our yearlong journey together";
    expect(mail.text).toContain(`${sentence}: https://example.com/assessment`);
    expect(mail.html.replace(/<[^>]+>/g, "")).toContain(`${sentence}.`);
    expect(mail.html).toContain('href="https://example.com/assessment"');
    expect(mail.text + mail.html).not.toContain("Before our first session");
  });
});

describe("bringing a pair together", () => {
  it("keeps the record she has come in with, or failing that the one that was invited", async () => {
    const { suggestKeep, cameOverWords } = await import("@/lib/setup/people-merge");
    const cameIn = person("Ana", "Ruiz", "ana@example.com", { has_password: true });
    const invited = person("Ana", "Ruiz", "ana.ruiz@example.org", { invited_at: new Date(), invite_failed: false, invite_delivery: "delivered" });
    const fromList = person("Ana", "Ruiz", "a.ruiz@example.net", { has_scores: true });
    expect(suggestKeep([invited, cameIn])).toEqual({ keepId: cameIn.id, sure: true });
    expect(suggestKeep([fromList, invited])).toEqual({ keepId: invited.id, sure: true });
    // Both invited, or both come in: Leah decides.
    expect(suggestKeep([invited, { ...fromList, invited_at: new Date() }]).sure).toBe(false);
    expect(suggestKeep([cameIn, { ...invited, has_password: true }]).sure).toBe(false);
    expect(suggestKeep([fromList, person("Ana", "Ruiz", "ana3@example.com")]).sure).toBe(false);

    expect(cameOverWords({ assessments: 1, blueprints: 1 })).toBe("her scores and her Blueprint");
    expect(cameOverWords({ assessments: 2, course_grants: 1, room_items: 3 })).toBe("her scores, her courses and her room");
    expect(cameOverWords({ wall_items: 2 })).toBe("everything she had");
    expect(cameOverWords({})).toBe("");
  });

  it("sums up the emails of the last month in a sentence", async () => {
    const { deliveryCountsLine } = await import("@/lib/email/delivery");
    expect(deliveryCountsLine({ sent: 10, delivered: 10, onItsWay: 0, notReached: 0, neverLeft: 0 })).toBe("Of 10 emails in the last 30 days, all 10 reached the inbox.");
    expect(deliveryCountsLine({ sent: 9, delivered: 6, onItsWay: 2, notReached: 1, neverLeft: 1 })).toBe(
      "Of 10 emails in the last 30 days: 6 reached the inbox, 2 sent and not confirmed yet, 1 came back, 1 never left.",
    );
    expect(deliveryCountsLine({ sent: 0, delivered: 0, onItsWay: 0, notReached: 0, neverLeft: 0 })).toBe("No emails in the last 30 days.");
  });
});
