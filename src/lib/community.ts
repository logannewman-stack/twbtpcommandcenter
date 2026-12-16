// What a woman is allowed to see at the Table. Pure functions so the privacy rules are tested.
//
// "Post without my name": other members see the words, never the name, the photo or the member id,
// in the page or in any data sent to the browser. Replies and reactions the author adds inside her
// own anonymous thread are masked too, so a "thank you all" reply can't give her away.

import { room as roomInfo } from "./program";

/** Open question in the spec (Section 16). Suggested answer: Leah only. Set false for "no one". */
export const LEAH_SEES_ANONYMOUS_NAMES = true;

export type Viewer = { id: string; role: "member" | "admin" | "client"; team?: boolean };

export type AuthorRow = {
  member_id: string;
  first_name: string;
  last_name: string;
  photo_path: string | null;
};

export type PostRow = AuthorRow & {
  id: string;
  room: string;
  body: string;
  photo_path_post: string | null;
  anonymous: boolean;
  pinned: boolean;
  hidden: boolean;
  created_at: Date;
  updated_at: Date;
  reply_count: number;
};

export type ReplyRow = AuthorRow & {
  id: string;
  post_id: string;
  body: string;
  hidden: boolean;
  created_at: Date;
  updated_at: Date;
};

export type ReactionRow = { target_id: string; member_id: string; first_name: string; last_name: string };

export type ViewAuthor = { name: string; initials: string; photoKey: string | null; memberId: string } | null;

export type ViewReaction = { label: string; names: string[]; mine: boolean };

export type ViewPost = {
  id: string;
  room: string;
  roomName: string;
  body: string;
  photoKey: string | null;
  createdAt: Date;
  edited: boolean;
  pinned: boolean;
  hidden: boolean;
  anonymous: boolean;
  /** null when the viewer may not know who wrote it */
  author: ViewAuthor;
  authorLabel: string;
  isMine: boolean;
  canEdit: boolean;
  canModerate: boolean;
  replyCount: number;
  reaction: ViewReaction;
};

export type ViewReply = {
  id: string;
  body: string;
  createdAt: Date;
  edited: boolean;
  hidden: boolean;
  author: ViewAuthor;
  authorLabel: string;
  isMine: boolean;
  canEdit: boolean;
  canModerate: boolean;
  reaction: ViewReaction;
};

function shortName(first: string, last: string) {
  return last ? `${first} ${last[0]}.` : first;
}

function initialsOf(first: string, last: string) {
  return ((first[0] ?? "") + (last[0] ?? "")).toUpperCase();
}

function authorOf(r: AuthorRow): NonNullable<ViewAuthor> {
  return { name: shortName(r.first_name, r.last_name), initials: initialsOf(r.first_name, r.last_name), photoKey: r.photo_path, memberId: r.member_id };
}

/** May this viewer see who wrote an anonymous post? */
export function seesAnonymousName(viewer: Viewer, authorId: string): boolean {
  return viewer.id === authorId || (viewer.role === "admin" && !viewer.team && LEAH_SEES_ANONYMOUS_NAMES);
}

function reactionView(
  label: string,
  rows: ReactionRow[],
  viewer: Viewer,
  maskMemberId: string | null,
): ViewReaction {
  const names: string[] = [];
  let mine = false;
  for (const r of rows) {
    if (r.member_id === viewer.id) {
      mine = true;
      continue;
    }
    if (maskMemberId && r.member_id === maskMemberId && !seesAnonymousName(viewer, maskMemberId)) {
      names.push("the author");
    } else {
      names.push(r.first_name);
    }
  }
  if (mine) names.unshift("you");
  return { label, names, mine };
}

export function toViewPost(row: PostRow, viewer: Viewer, reactions: ReactionRow[]): ViewPost {
  const info = roomInfo(row.room);
  const isMine = row.member_id === viewer.id;
  const showName = !row.anonymous || seesAnonymousName(viewer, row.member_id);
  const author = showName ? authorOf(row) : null;
  let authorLabel = author?.name ?? "A friend at the Table";
  if (row.anonymous && isMine) authorLabel = "You, without your name";
  else if (row.anonymous && author) authorLabel = `${author.name}, shared without her name`;
  return {
    id: row.id,
    room: row.room,
    roomName: info?.name ?? row.room,
    body: row.body,
    photoKey: row.photo_path_post,
    createdAt: row.created_at,
    edited: row.updated_at.getTime() - row.created_at.getTime() > 60_000,
    pinned: row.pinned,
    hidden: row.hidden,
    anonymous: row.anonymous,
    author: row.anonymous && isMine ? null : author,
    authorLabel,
    isMine,
    canEdit: isMine,
    canModerate: viewer.role === "admin",
    replyCount: row.reply_count,
    reaction: reactionView(info?.reaction ?? "I've been there", reactions, viewer, row.anonymous ? row.member_id : null),
  };
}

export function toViewReply(
  row: ReplyRow,
  post: Pick<PostRow, "member_id" | "anonymous" | "room">,
  viewer: Viewer,
  reactions: ReactionRow[],
): ViewReply {
  const isMine = row.member_id === viewer.id;
  const isAnonAuthor = post.anonymous && row.member_id === post.member_id;
  const showName = !isAnonAuthor || seesAnonymousName(viewer, row.member_id);
  const author = showName ? authorOf(row) : null;
  let authorLabel = author?.name ?? "The author";
  if (isAnonAuthor && isMine) authorLabel = "You, without your name";
  return {
    id: row.id,
    body: row.body,
    createdAt: row.created_at,
    edited: row.updated_at.getTime() - row.created_at.getTime() > 60_000,
    hidden: row.hidden,
    author: isAnonAuthor && isMine ? null : author,
    authorLabel,
    isMine,
    canEdit: isMine,
    canModerate: viewer.role === "admin",
    reaction: reactionView(roomInfo(post.room)?.reaction ?? "I've been there", reactions, viewer, post.anonymous ? post.member_id : null),
  };
}

/** "Maria, Tasha and you" */
export function reactionSentence(r: ViewReaction): string {
  const n = r.names;
  if (!n.length) return "";
  if (n.length === 1) return n[0];
  if (n.length === 2) return `${n[0]} and ${n[1]}`;
  return `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
}
