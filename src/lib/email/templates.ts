// Email templates: ivory background, navy text, Cormorant headings, one clear button.
// Copy rules apply here too: no dashes, nothing about AI, warm and plain.

import { loungeUrl } from "../env";

const NAVY = "#14233C";
const IVORY = "#FBF8F2";
const CREAM = "#F5EFE4";
const LINE = "#E6DAC4";
const BODY = "#3B4658";
const GOLD_DARK = "#8A6A3D";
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

function layout(opts: { heading: string; bodyHtml: string; button?: { text: string; href: string }; footerNote?: string }): string {
  const button = opts.button
    ? `<tr><td style="padding:8px 36px 36px"><a href="${esc(opts.button.href)}" style="display:inline-block;background:${NAVY};color:${IVORY};border-radius:999px;padding:15px 28px;text-decoration:none;font-family:${SANS};font-size:15px;font-weight:600">${esc(opts.button.text)}</a></td></tr>`
    : `<tr><td style="padding:0 0 20px"></td></tr>`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(opts.heading)}</title></head>
<body style="margin:0;padding:0;background:${CREAM}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CREAM}"><tr><td align="center" style="padding:32px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${IVORY};border:1px solid ${LINE};border-radius:18px">
<tr><td style="padding:34px 36px 6px;font-family:${SANS};font-size:11px;font-weight:600;letter-spacing:0.18em;text-transform:uppercase;color:${GOLD_DARK}">The Owners' Lounge</td></tr>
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

// ---------------------------------------------------------------------------------------------

export function invitationEmail(p: { firstName: string; link: string; needsAssessment: boolean; assessmentUrl: string }): Rendered {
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
    para("Nothing here is due. When you have five minutes, here are three easy first steps:") +
    `<ol style="margin:0 0 18px;padding-left:20px;font-family:${SANS};font-size:16px;line-height:1.6;color:${BODY}">${steps
      .map((s) => `<li style="margin-bottom:6px">${esc(s)}</li>`)
      .join("")}</ol>` +
    (p.needsAssessment
      ? para(
          `Before our first session, please take your <a href="${esc(p.assessmentUrl)}" style="color:${NAVY}">Personal Capacity Assessment</a>. Your scores are the start of your Blueprint.`,
        )
      : "") +
    para("I'm so glad you're here.<br>Leah") +
    `<p style="margin:0 0 8px;font-family:${SANS};font-size:13px;line-height:1.6;color:#5A6475">This link is just for you and works once. If it stops working, ask for a fresh one at ${esc(
      loungeUrl("/login"),
    )}.</p>`;
  return {
    subject: "Welcome to The Owners' Lounge",
    html: layout({ heading: `Welcome, ${p.firstName}.`, bodyHtml: body, button: { text: "Come on in", href: p.link }, footerNote: "You're getting this because you joined The Woman Behind the Practice." }),
    text: textBlock([
      `Hi ${p.firstName},`,
      "",
      "Welcome to The Owners' Lounge. This is your space for 2027: your Becoming Blueprint, every guide and tool, your calendar, and the women walking this year with you.",
      "",
      "Nothing here is due. When you have five minutes, here are three easy first steps:",
      ...steps.map((s, i) => `${i + 1}. ${s}`),
      "",
      p.needsAssessment ? `Before our first session, please take your Personal Capacity Assessment: ${p.assessmentUrl}` : null,
      "",
      `Come on in: ${p.link}`,
      "",
      "I'm so glad you're here.",
      "Leah",
    ]),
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
