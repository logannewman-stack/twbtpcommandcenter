import { describe, expect, it } from "vitest";
import { toViewPost, toViewReply, type PostRow, type ReactionRow, type ReplyRow } from "@/lib/community";

const sofia = { member_id: "sofia", first_name: "Sofia", last_name: "Marino", photo_path: "avatars/sofia.jpg" };
const maria = { member_id: "maria", first_name: "Maria", last_name: "Santos", photo_path: null };
const t = new Date("2027-02-10T15:00:00Z");
const anonPost: PostRow = { ...sofia, id: "p1", room: "heart", body: "Waiting on news.", photo_path_post: null, anonymous: true, pinned: false, hidden: false, created_at: t, updated_at: t, reply_count: 2 };
const reactions: ReactionRow[] = [
  { target_id: "p1", member_id: "sofia", first_name: "Sofia", last_name: "Marino" },
  { target_id: "p1", member_id: "maria", first_name: "Maria", last_name: "Santos" },
];
const asMaria = { id: "maria", role: "member" as const };
const asSofia = { id: "sofia", role: "member" as const };
const asLeah = { id: "leah", role: "admin" as const };

describe("anonymous posts", () => {
  it("hide her name, photo and id from other women", () => {
    const v = toViewPost(anonPost, asMaria, reactions);
    expect(v.author).toBeNull();
    expect(v.authorLabel).toBe("A friend at the Table");
    expect(JSON.stringify(v)).not.toMatch(/Sofia|Marino|sofia/);
  });

  it("show the author that it is hers, without her name", () => {
    const v = toViewPost(anonPost, asSofia, reactions);
    expect(v.authorLabel).toBe("You, without your name");
    expect(v.isMine).toBe(true);
  });

  it("show Leah the name, marked as shared without it", () => {
    const v = toViewPost(anonPost, asLeah, reactions);
    expect(v.authorLabel).toBe("Sofia M., shared without her name");
  });

  it("mask the author's own replies and reactions in her thread", () => {
    const reply: ReplyRow = { ...sofia, id: "r1", post_id: "p1", body: "Thank you all.", hidden: false, created_at: t, updated_at: t };
    const v = toViewReply(reply, anonPost, asMaria, []);
    expect(v.author).toBeNull();
    expect(v.authorLabel).toBe("The author");
    const post = toViewPost(anonPost, asMaria, reactions);
    expect(post.reaction.names).toContain("the author");
    expect(post.reaction.names).not.toContain("Sofia");
  });

  it("leave named posts and other women's replies alone", () => {
    const named = toViewPost({ ...anonPost, anonymous: false }, asMaria, []);
    expect(named.authorLabel).toBe("Sofia M.");
    const reply: ReplyRow = { ...maria, id: "r2", post_id: "p1", body: "Holding you.", hidden: false, created_at: t, updated_at: t };
    expect(toViewReply(reply, anonPost, asSofia, []).authorLabel).toBe("Maria S.");
  });
});
