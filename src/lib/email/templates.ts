// Email templates: ivory background, navy text, Cormorant headings, one clear button.
// Copy rules apply here too: no dashes, nothing about AI, warm and plain.

import { loungeUrl } from "../env";

const NAVY = "#14233C";
const IVORY = "#FBF8F2";
const CREAM = "#F5EFE4";
const LINE = "#E6DAC4";
const BODY = "#3B4658";
const GOLD_DARK = "#7A5C31";
const SERIF = "'Cormorant Garamond', Georgia, 'Times New Roman', serif";
const SANS = "'DM Sans', Helvetica, Arial, sans-serif";

export function esc(s: string | null | undefined): string {
  return (s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

type Rendered = { subject: string; html: string; text: string };

function para(html: string) {
  return `<p style="margin:0 0 16px;font-family:${SANS};font-size:16px;line-height:1.6;color:${BODY}">${html}</p>`;
}

function label(text: string) {
  return `<p style="margin:24px 0 6px;font-family:${SANS};font-size:11px;font-weight:600;letter-spacing:0.18em;text-transform:uppercase;color:${GOLD_DARK}">${esc(text)}</p>`;
}

function quote(text: string) {
  return `<p style="margin:0 0 16px;font-family:${SERIF};font-style:italic;font-size:21px;line-height:1.45;color:${NAVY}">${esc(text)}</p>`;
}

function layout(opts: { heading: string; bodyHtml: string; button?: { text: string; href: string }; footerNote?: string; eyebrow?: string }): string {
  const button = opts.button
    ? `<tr><td style="padding:8px 36px 36px"><a href="${esc(opts.button.href)}" style="display:inline-block;background:${NAVY};color:${IVORY};border-radius:999px;padding:15px 28px;text-decoration:none;font-family:${SANS};font-size:15px;font-weight:600">${esc(opts.button.text)}</a></td></tr>`
    : `<tr><td style="padding:0 0 20px"></td></tr>`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(opts.heading)}</title></head>
<body style="margin:0;padding:0;background:${CREAM}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CREAM}"><tr><td align="center" style="padding:32px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${IVORY};border:1px solid ${LINE};border-radius:18px">
<tr><td style="padding:34px 36px 6px;font-family:${SANS};font-size:11px;font-weight:600;letter-spacing:0.18em;text-transform:uppercase;color:${GOLD_DARK}">${esc(opts.eyebrow ?? "The Owners' Lounge")}</td></tr>
<tr><td style="padding:0 36px 12px;font-family:${SERIF};font-size:32px;font-weight:500;line-height:1.2;color:${NAVY}">${esc(opts.heading)}</td></tr>
<tr><td style="padding:8px 36px 0">${opts.bodyHtml}</td></tr>
${button}
</table>
<p style="max-width:560px;margin:18px auto 0;font-family:${SANS};font-size:13px;line-height:1.6;color:#5A6475;text-align:center">Leah Roling Coaching · The Woman Behind the Practice · 2027<br>${opts.footerNote ?? `You can choose which emails you get in <a href="${loungeUrl("/me#settings")}" style="color:#5A6475">your settings</a>.`}</p>
</td></tr></table></body></html>`;
}

function textBlock(lines: (string | null | undefined | false)[]): string {
  return lines.filter((l) => l !== null && l !== undefined && l !== false).join("\n");
}

/** Her username, set apart so it is easy to find again. */
function usernameBox(email: string) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px;width:100%;background:${CREAM};border:1px solid ${LINE};border-radius:12px"><tr><td style="padding:14px 18px;font-family:${SANS};font-size:14px;line-height:1.5;color:${BODY}"><span style="display:block;font-size:11px;font-weight:600;letter-spacing:0.18em;text-transform:uppercase;color:${GOLD_DARK}">Your username</span><span style="font-size:17px;color:${NAVY}">${esc(email)}</span></td></tr></table>`;
}

// ---------------------------------------------------------------------------------------------

export function invitationEmail(p: { firstName: string; email: string; link: string; needsAssessment: boolean; assessmentUrl: string }): Rendered {
  const steps = [
    "Add the year to your calendar, so every Friday session is already there.",
    "Fill in Get to Know Me, so the group can start meeting you.",
    "Open your Blueprint. I'll let you know the moment yours is ready.",
  ];
  const body =
    para(`Hi ${esc(p.firstName)},`) +
    para(
      "Welcome to The Owners' Lounge. This is your space for 2027: your Becoming Blueprint, every guide and tool, your calendar, and the women walking this year with you.",
    ) +
    para("To come in, choose your password with the button below. After that, sign in anytime with your username and password.") +
    usernameBox(p.email) +
    para("Nothing here is due. When you have five minutes, here are three easy first steps:") +
    `<ol style="margin:0 0 18px;padding-left:20px;font-family:${SANS};font-size:16px;line-height:1.6;color:${BODY}">${steps
      .map((s) => `<li style="margin-bottom:6px">${esc(s)}</li>`)
      .join("")}</ol>` +
    (p.needsAssessment
      ? para(
          `As soon as you can, please take your <a href="${esc(p.assessmentUrl)}" style="color:${NAVY}">Personal Capacity Assessment</a> if you haven't already, so that I can prepare your Blueprint for our yearlong journey together.`,
        )
      : "") +
    para("I'm so glad you're here.<br>Leah") +
    linkNote();
  return {
    subject: "Welcome to The Owners' Lounge",
    html: layout({ heading: `Welcome, ${p.firstName}.`, bodyHtml: body, button: { text: "Choose my password", href: p.link }, footerNote: "You're getting this because you joined The Woman Behind the Practice." }),
    text: textBlock([
      `Hi ${p.firstName},`,
      "",
      "Welcome to The Owners' Lounge. This is your space for 2027: your Becoming Blueprint, every guide and tool, your calendar, and the women walking this year with you.",
      "",
      "To come in, choose your password here:",
      p.link,
      "",
      `Your username: ${p.email}`,
      `After that, sign in anytime at ${loungeUrl("/login")}`,
      "",
      "Nothing here is due. When you have five minutes, here are three easy first steps:",
      ...steps.map((s, i) => `${i + 1}. ${s}`),
      "",
      p.needsAssessment
        ? `As soon as you can, please take your Personal Capacity Assessment if you haven't already, so that I can prepare your Blueprint for our yearlong journey together: ${p.assessmentUrl}`
        : null,
      "",
      "I'm so glad you're here.",
      "Leah",
    ]),
  };
}

function linkNote() {
  return `<p style="margin:0 0 8px;font-family:${SANS};font-size:13px;line-height:1.6;color:#5A6475">This button is just for you and works for 14 days. If it stops working, choose a password anytime at ${esc(
    loungeUrl("/auth/forgot"),
  )}.</p>`;
}

/** For someone who takes Leah's courses: her username, a way to choose her password, and what is waiting. */
export function courseInvitationEmail(p: { firstName: string; email: string; link: string; courses: string[] }): Rendered {
  const what = p.courses.length === 1 ? `“${p.courses[0]}” is` : p.courses.length ? "your courses are" : "your course space is";
  const body =
    para(`Hi ${esc(p.firstName)},`) +
    para(`I'm so glad you're here. ${esc(what[0].toUpperCase() + what.slice(1))} ready for you, with every lesson, video and download in one private place.`) +
    (p.courses.length > 1 ? `<ul style="margin:0 0 18px;padding-left:20px;font-family:${SANS};font-size:16px;line-height:1.6;color:${BODY}">${p.courses.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>` : "") +
    para("To come in, choose your password with the button below. After that, sign in anytime with your username and password.") +
    usernameBox(p.email) +
    para("Go at your own pace. Your place is saved, so you can pick up right where you left off.<br>Leah") +
    linkNote();
  return {
    subject: p.courses.length === 1 ? `“${p.courses[0]}” is ready for you` : "Your course with Leah is ready",
    html: layout({
      eyebrow: "Leah Roling Coaching",
      heading: `Welcome, ${p.firstName}.`,
      bodyHtml: body,
      button: { text: "Choose my password", href: p.link },
      footerNote: "You're getting this because Leah opened a course for you.",
    }),
    text: textBlock([
      `Hi ${p.firstName},`,
      "",
      `I'm so glad you're here. ${what[0].toUpperCase() + what.slice(1)} ready for you, with every lesson, video and download in one private place.`,
      ...(p.courses.length > 1 ? p.courses.map((c) => `  ${c}`) : []),
      "",
      "To come in, choose your password here:",
      p.link,
      "",
      `Your username: ${p.email}`,
      `After that, sign in anytime at ${loungeUrl("/login")}`,
      "",
      "Leah",
    ]),
  };
}

/** Someone Leah coaches one on one, or brings into a group, with no course (yet). */
export function coachingInvitationEmail(p: { firstName: string; email: string; link: string; coaching: boolean; groups: string[] }): Rendered {
  const parts = [
    ...(p.coaching ? ["a private line, just for the two of us, where you can write to me between sessions"] : []),
    ...p.groups.map((g) => `a place for ${g}, to share with the women in it`),
  ];
  const what = parts.length ? parts.join(", and ") : "a private place for our work together";
  const body =
    para(`Hi ${esc(p.firstName)},`) +
    para(`I'm so glad we're working together. Your private space with me is ready: ${esc(what)}.`) +
    para("To come in, choose your password with the button below. After that, sign in anytime with your username and password.") +
    usernameBox(p.email) +
    para("I can't wait to hear from you.<br>Leah") +
    linkNote();
  return {
    subject: "Your private space with Leah is ready",
    html: layout({
      eyebrow: "Leah Roling Coaching",
      heading: `Welcome, ${p.firstName}.`,
      bodyHtml: body,
      button: { text: "Choose my password", href: p.link },
      footerNote: "You're getting this because Leah invited you to work with her.",
    }),
    text: textBlock([
      `Hi ${p.firstName},`,
      "",
      `I'm so glad we're working together. Your private space with me is ready: ${what}.`,
      "",
      "To come in, choose your password here:",
      p.link,
      "",
      `Your username: ${p.email}`,
      `After that, sign in anytime at ${loungeUrl("/login")}`,
      "",
      "Leah",
    ]),
  };
}

/** Someone joining Leah's team: what they'll help with, and what stays Leah's alone. */
export function teamInvitationEmail(p: { firstName: string; email: string; link: string }): Rendered {
  const body =
    para(`Hi ${esc(p.firstName)},`) +
    para("Leah has added you to her team for The Owners&rsquo; Lounge. You&rsquo;ll see Leah&rsquo;s Desk, Courses, and People and invitations, so you can help with uploads, invitations and the Library.") +
    para("A few things stay Leah&rsquo;s alone: the private lines, notes the women share with her, and the names on posts made without a name.") +
    para("To come in, choose your password with the button below. After that, sign in anytime with your username and password.") +
    usernameBox(p.email) +
    linkNote();
  return {
    subject: "You're on Leah's team for The Owners' Lounge",
    html: layout({
      eyebrow: "The Owners’ Lounge",
      heading: `Welcome to the team, ${p.firstName}.`,
      bodyHtml: body,
      button: { text: "Choose my password", href: p.link },
      footerNote: "You're getting this because Leah added you to her team.",
    }),
    text: textBlock([
      `Hi ${p.firstName},`,
      "",
      "Leah has added you to her team for The Owners' Lounge. You'll see Leah's Desk, Courses, and People and invitations.",
      "The private lines, notes the women share with Leah, and the names on posts made without a name stay Leah's alone.",
      "",
      "To come in, choose your password here:",
      p.link,
      "",
      `Your username: ${p.email}`,
      `After that, sign in anytime at ${loungeUrl("/login")}`,
    ]),
  };
}

/** A new course for someone who already has her password. */
export function courseReadyEmail(p: { firstName: string; title: string; href: string }): Rendered {
  const body =
    para(`Hi ${esc(p.firstName)}, Leah has opened a new course for you: <strong>${esc(p.title)}</strong>.`) +
    para("It's waiting with your other courses whenever you're ready. Sign in with your username and password.");
  return {
    subject: `New for you: ${p.title}`,
    html: layout({ eyebrow: "Leah Roling Coaching", heading: "Something new is waiting.", bodyHtml: body, button: { text: "Open the course", href: p.href }, footerNote: "You're getting this because Leah opened a course for you." }),
    text: textBlock([`Hi ${p.firstName}, Leah has opened a new course for you: ${p.title}.`, "", p.href]),
  };
}

/** Choose (or change) a password. */
export function passwordEmail(p: { firstName: string; link: string }): Rendered {
  const body =
    para(`Hi ${esc(p.firstName)}, here is your link to choose a password.`) +
    para("It works once, for the next hour. If you didn't ask for it, you can let this email go: your password hasn't changed.");
  return {
    subject: "Choose your password",
    html: layout({ eyebrow: "Leah Roling Coaching", heading: "Choose your password.", bodyHtml: body, button: { text: "Choose my password", href: p.link }, footerNote: "You asked for a password link." }),
    text: textBlock([`Hi ${p.firstName}, here is your link to choose a password:`, p.link, "", "It works once, for the next hour. If you didn't ask for it, you can let this email go."]),
  };
}

export function signInEmail(p: { firstName: string; link: string }): Rendered {
  const body =
    para(`Hi ${esc(p.firstName)}, here is your way into The Owners' Lounge.`) +
    para("The link works once, for the next 15 minutes. If you didn't ask for it, you can let this email go.");
  return {
    subject: "Your link to The Owners' Lounge",
    html: layout({ heading: "Come on in.", bodyHtml: body, button: { text: "Sign in", href: p.link }, footerNote: "You asked for a sign in link." }),
    text: textBlock([
      `Hi ${p.firstName}, here is your way into The Owners' Lounge:`,
      p.link,
      "",
      "The link works once, for the next 15 minutes. If you didn't ask for it, you can let this email go.",
    ]),
  };
}

export function sessionReminderEmail(p: {
  firstName: string;
  monthName: string;
  theme: string;
  themeTitle: string;
  dayText: string;
  timeText: string;
  joinLink: string | null;
}): Rendered {
  const body =
    para(`Hi ${esc(p.firstName)}, we gather tomorrow.`) +
    label("Tomorrow") +
    `<p style="margin:0 0 4px;font-family:${SERIF};font-size:26px;color:${NAVY}">${esc(p.dayText)}</p>` +
    para(`${esc(p.timeText)} · ${esc(p.themeTitle)}`) +
    para("Come as you are. Bring your Blueprint if you have it handy.");
  const href = p.joinLink ?? loungeUrl("/");
  return {
    subject: `Tomorrow: The Woman Behind the Practice, ${p.monthName}`,
    html: layout({ heading: p.theme, bodyHtml: body, button: { text: p.joinLink ? "Join the session" : "Open The Owners' Lounge", href } }),
    text: textBlock([
      `Hi ${p.firstName}, we gather tomorrow.`,
      `${p.dayText}, ${p.timeText}`,
      p.themeTitle,
      p.joinLink ? `Join the session: ${p.joinLink}` : null,
    ]),
  };
}

export function replyAlertEmail(p: { firstName: string; names: string[]; postUrl: string }): Rendered {
  const who = listNames(p.names);
  const body = para(`Hi ${esc(p.firstName)}, ${esc(who)} replied to your post at the Table.`);
  return {
    subject: `${who} replied to your post`,
    html: layout({ heading: "A reply for you.", bodyHtml: body, button: { text: "See the conversation", href: p.postUrl } }),
    text: textBlock([`Hi ${p.firstName}, ${who} replied to your post at the Table.`, p.postUrl]),
  };
}

export function buddyMessageEmail(p: { firstName: string; fromName: string; body: string; isBuddy: boolean; fromId: string }): Rendered {
  const who = p.isBuddy ? "your Becoming Buddy" : "a friend at the Table";
  const html = para(`Hi ${esc(p.firstName)}, ${esc(p.fromName)}, ${who}, sent you a note.`) + quote(p.body);
  const href = p.isBuddy ? loungeUrl("/table#buddy") : loungeUrl(`/meet/${p.fromId}`);
  return {
    subject: p.isBuddy ? `A note from ${p.fromName}, your Becoming Buddy` : `A note from ${p.fromName}`,
    html: layout({ heading: p.isBuddy ? "From your Buddy." : `From ${p.fromName}.`, bodyHtml: html, button: { text: "Write back", href } }),
    text: textBlock([`Hi ${p.firstName}, ${p.fromName} sent you a note:`, "", p.body, "", href]),
  };
}

export function blueprintReadyEmail(p: { firstName: string }): Rendered {
  const body =
    para(`Hi ${esc(p.firstName)}, your 2027 Becoming Blueprint is waiting for you in The Owners' Lounge.`) +
    para("It holds your Becoming Compass, your scores and your direction for the year. Open it whenever you're ready.");
  return {
    subject: "Your Becoming Blueprint is ready",
    html: layout({ heading: "Your Blueprint is here.", bodyHtml: body, button: { text: "Open my Blueprint", href: loungeUrl("/blueprint") } }),
    text: textBlock([`Hi ${p.firstName}, your 2027 Becoming Blueprint is waiting for you in The Owners' Lounge.`, loungeUrl("/blueprint")]),
  };
}

/** The Concierge private line. Names and a link only: the words stay inside the Lounge. */
export function privateLineEmail(p: { toFirstName: string; fromName: string; toLeah: boolean; href: string }): Rendered {
  const body = p.toLeah
    ? para(`${esc(p.fromName)} wrote to you on her private line in The Owners' Lounge.`)
    : para(`Hi ${esc(p.toFirstName)}, Leah wrote back to you on your private line.`);
  return {
    subject: p.toLeah ? `${p.fromName} wrote on her private line` : "Leah wrote back",
    html: layout({
      heading: p.toLeah ? `A note from ${p.fromName}.` : "A note from Leah.",
      bodyHtml: body,
      button: { text: p.toLeah ? "Read and reply" : "Read it", href: p.href },
      footerNote: "Private line messages always reach you, even in a quiet week.",
    }),
    text: textBlock([p.toLeah ? `${p.fromName} wrote to you on her private line.` : `Hi ${p.toFirstName}, Leah wrote back to you on your private line.`, p.href]),
  };
}

/**
 * My Room. To her: Leah added something, with its title. To Leah: who added or answered. Only the
 * title travels; what's inside stays in the Lounge.
 */
export function roomEmail(p: { toFirstName: string; fromName: string; toLeah: boolean; what: "added" | "answered"; title: string; isTask?: boolean; href: string }): Rendered {
  const title = p.title.slice(0, 140);
  const line = p.toLeah
    ? p.what === "answered"
      ? `${p.fromName} answered in her room: “${title}”.`
      : `${p.fromName} added to her room: “${title}”.`
    : p.what === "answered"
      ? `Hi ${p.toFirstName}, Leah answered in your room: “${title}”.`
      : `Hi ${p.toFirstName}, Leah ${p.isTask ? "left you something to work on" : "added something to your room"}: “${title}”.`;
  const subject = p.toLeah
    ? p.what === "answered"
      ? `${p.fromName} answered in her room`
      : `${p.fromName} added to her room`
    : p.what === "answered"
      ? "Leah answered in your room"
      : p.isTask
        ? "Something from Leah to work on"
        : "Leah added something to your room";
  return {
    subject,
    html: layout({
      heading: p.toLeah ? `From ${p.fromName}'s room.` : "In your room.",
      bodyHtml: para(esc(line)),
      button: { text: p.toLeah ? "Open her room" : "Open your room", href: p.href },
      footerNote: p.toLeah ? "Only you and she can see her room." : "Only you and Leah can see your room.",
    }),
    text: textBlock([line, p.href]),
  };
}

export type FridaySummaryData = {
  firstName: string;
  monthName: string;
  theme: string;
  themeTitle: string;
  next: { dayText: string; timeText: string; themeTitle: string } | null;
  newInLibrary: string[];
  tableHighlights: string[];
  wallHighlights: string[];
  birthdays: string[];
  leahNote: string | null;
  question: string | null;
  /** This Week from Leah: the week's title and its line. */
  weekLine?: { title: string | null; line: string } | null;
};

export function fridaySummaryEmail(d: FridaySummaryData): Rendered {
  let body = para(`Good morning, ${esc(d.firstName)}. Here's your week in The Owners' Lounge. Take what you need and leave the rest.`);
  const text: (string | null)[] = [`Good morning, ${d.firstName}. Here's your week in The Owners' Lounge.`, ""];

  if (d.leahNote) {
    body += label("A note from Leah") + quote(d.leahNote);
    text.push("A note from Leah", d.leahNote, "");
  }
  if (d.next) {
    body +=
      label("Next gathering") +
      `<p style="margin:0 0 4px;font-family:${SERIF};font-size:24px;color:${NAVY}">${esc(d.next.dayText)}</p>` +
      para(`${esc(d.next.timeText)} · ${esc(d.next.themeTitle)}`);
    text.push("Next gathering", `${d.next.dayText}, ${d.next.timeText}`, d.next.themeTitle, "");
  }
  body += label(`This month · ${d.monthName}`) + para(esc(d.themeTitle));
  text.push(`This month: ${d.themeTitle}`, "");

  const lists: [string, string[]][] = [
    ["New in the Library", d.newInLibrary],
    ["At the Table", d.tableHighlights],
    ["On the Celebration Wall", d.wallHighlights],
    ["Birthdays this week", d.birthdays],
  ];
  for (const [title, items] of lists) {
    if (!items.length) continue;
    body +=
      label(title) +
      `<ul style="margin:0 0 12px;padding-left:18px;font-family:${SANS};font-size:15px;line-height:1.6;color:${BODY}">${items
        .map((i) => `<li style="margin-bottom:4px">${esc(i)}</li>`)
        .join("")}</ul>`;
    text.push(title, ...items.map((i) => `  ${i}`), "");
  }
  if (d.question) {
    body += label("This week's question from Leah") + quote(d.question);
    text.push("This week's question from Leah", d.question, "");
  }
  if (d.weekLine) {
    body += label(d.weekLine.title ? `This Week from Leah · ${d.weekLine.title}` : "This Week from Leah") + quote(d.weekLine.line);
    text.push(d.weekLine.title ? `This Week from Leah: ${d.weekLine.title}` : "This Week from Leah", d.weekLine.line, "");
  }
  text.push(loungeUrl("/"));
  return {
    subject: `Your Friday in The Owners' Lounge`,
    html: layout({ heading: d.theme === "The Woman Behind the Practice" ? "Your Friday." : `${d.monthName}: ${d.theme}`, bodyHtml: body, button: { text: "Open The Owners' Lounge", href: loungeUrl("/") } }),
    text: textBlock(text),
  };
}

export function listNames(names: string[]): string {
  const unique = [...new Set(names)];
  if (unique.length <= 1) return unique[0] ?? "Someone";
  if (unique.length === 2) return `${unique[0]} and ${unique[1]}`;
  return `${unique.slice(0, -1).join(", ")} and ${unique[unique.length - 1]}`;
}
