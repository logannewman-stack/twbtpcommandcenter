// The tour: a stop for each room, in the order of the menu, and under each one the things she can
// do there. Each stop opens its room behind the card, so she sees the real thing while she reads
// about it. Pure, so it can be tested. Copy rules apply: no dashes or hyphens, no "AI", nothing
// that scolds. Every button named here is spelled as it is on the page.

import type { IconName } from "@/components/Icons";

export type TourStop = {
  key: string;
  href: string;
  icon: IconName;
  title: string;
  body: string;
  /** What she can do in this room, one short line each. */
  points?: string[];
};

export type TourWho = {
  role: "member" | "admin" | "client";
  team?: boolean;
  level?: "becoming" | "legacy" | "concierge";
  firstName: string;
  hasCourses?: boolean;
  /** A private line with Leah: The Concierge Year, or coaching one on one. */
  hasLine?: boolean;
  /** Her first group, if she's in one. */
  group?: { id: string; name: string };
};

// The offer ------------------------------------------------------------------------------------

/** After she says not now, the offer waits this many days before it comes back. */
export const TOUR_ASK_GAP_DAYS = 3;
/** She is asked at most this many times. After that the tour waits in Get to Know Me. */
export const TOUR_ASKS_MAX = 3;

export type TourOffer = "first" | "again" | null;

export type TourState = {
  tour_seen_at: Date | null;
  tour_taken_at: Date | null;
  tour_asked_at: Date | null;
  tour_asks: number;
};

/**
 * Whether to ask her, as the page opens, if she'd like the tour. "first": she has never been asked.
 * "again": she has met it before (set it aside, or saw its first version) and never took it to the
 * end. Null: she has taken it, was asked a few days ago, or has said not now as often as we ask.
 */
export function tourOffer(m: TourState, at: Date): TourOffer {
  if (m.tour_taken_at) return null;
  if (m.tour_asks >= TOUR_ASKS_MAX) return null;
  if (m.tour_asked_at && at.getTime() - m.tour_asked_at.getTime() < TOUR_ASK_GAP_DAYS * 86_400_000) return null;
  return m.tour_asks > 0 || m.tour_seen_at ? "again" : "first";
}

/** The words on the card that asks. `where` is the page the tour can always be found on. */
export function tourOfferWords(offer: Exclude<TourOffer, null>, who: Pick<TourWho, "role" | "firstName">): { title: string; body: string; where: string } {
  const where = who.role === "client" ? "My Account" : "Get to Know Me";
  const place = who.role === "client" ? "your courses and everything Leah shares with you" : who.role === "admin" ? "the rooms you run" : "the Lounge";
  return {
    title: offer === "first" ? `Welcome in, ${who.firstName}.` : `Would you like the tour, ${who.firstName}?`,
    body:
      offer === "first"
        ? `Would you like a tour? It takes a few minutes and walks you through ${place}: every room, and what you can do in each.`
        : `There's a tour of ${place}, ready whenever you are. A few minutes, every room, and what you can do in each.`,
    where,
  };
}

// The stops ------------------------------------------------------------------------------------

function lineStop(who: TourWho): TourStop {
  return {
    key: "line",
    href: "/private",
    icon: "letter",
    title: "My line to Leah",
    body:
      who.role === "member" && who.level === "concierge"
        ? "Part of The Concierge Year: a private thread only you and Leah read. Write whenever something is on your heart."
        : "Part of your coaching with Leah: a private thread only you and Leah read. Write between sessions whenever something comes up.",
    points: ["Write your message and press Send. The thread keeps everything the two of you have said.", "A number in the menu tells you when Leah has written back."],
  };
}

function roomStop(): TourStop {
  return {
    key: "room",
    href: "/room",
    icon: "room",
    title: "My Room",
    body: "A room of your own with Leah. Only you and Leah can see it.",
    points: [
      "To work on: what Leah has given you to do, each with a Done box.",
      "Answer anything she shares, in your own words or with a file.",
      "Add to your room: your own notes, links and files. Videos play right here.",
      "Change or Take out anything you added yourself.",
    ],
  };
}

function groupStop(group: { id: string; name: string }): TourStop {
  return {
    key: "group",
    href: `/groups/${group.id}`,
    icon: "people",
    title: group.name,
    body: "Your group's own table. Only the people in it, Leah and her team can read what's shared here.",
    points: ["Share with the group: a question, a win, or what you're working through.", "Reply to anyone, and Take down anything of yours."],
  };
}

export function tourFor(who: TourWho): TourStop[] {
  if (who.role === "client") return clientTour(who);
  if (who.role === "admin") return deskTour(who);
  return loungeTour(who);
}

function loungeTour(who: TourWho): TourStop[] {
  const stops: TourStop[] = [
    {
      key: "hello",
      href: "/",
      icon: "spark",
      title: `Welcome in, ${who.firstName}.`,
      body: "This is where your year lives: your Blueprint, the calendar, every guide, and the women walking it with you. Here is a look around every room, and what you can do in each. Take what you need. Leave the rest.",
    },
    {
      key: "welcome",
      href: "/",
      icon: "home",
      title: "Welcome",
      body: "Your home page: where you are in the year, and what comes next.",
      points: [
        "This Week from Leah is a short note that changes every Monday morning. Past weeks keeps the earlier ones.",
        "Next gathering counts down to the Friday session. Join the session appears 15 minutes before it starts.",
        "Add to my calendar puts the year into Google, Apple or Outlook, and keeps itself up to date.",
        "Once a replay is posted, you can watch the session again from here.",
        "Take a quiet week, at the top, pauses the Friday summary and alerts until Monday.",
      ],
    },
    {
      key: "month",
      href: "/",
      icon: "calendar",
      title: "Your month",
      body: "Further down the same page is the month itself.",
      points: [
        "This month in your Blueprint: the theme, and the pages to open.",
        "Your one thing this month: Strong in 15, The Joy List, Book Club or A huddle idea. Change it anytime.",
        "A note from Leah, what's new at the Table and on the Wall, and this month's birthdays.",
        "Your year at a glance: all twelve months and their books.",
      ],
    },
    {
      key: "library",
      href: "/library",
      icon: "library",
      title: "The Library",
      body: "Every guide and workbook for the year, ready to open or print.",
      points: [
        "Your own Blueprint sits at the top, to open or download.",
        "Filter by This month's picks, For you, For your relationships or For your practice.",
        "A gold dot marks anything new since your last visit.",
      ],
    },
    {
      key: "blueprint",
      href: "/blueprint",
      icon: "blueprint",
      title: "My Blueprint",
      body: "Your direction for the year, in one place.",
      points: [
        "My Becoming Statement: write it, and edit it whenever it changes.",
        "My Becoming Compass: your five scores, your true north and your word for the year.",
        "Quarterly check in: retake the assessment in April, July and October, with a reminder if you'd like one.",
        "My private notes stay yours unless you tick Share this note with Leah.",
        "Open or download your whole Blueprint, or go straight to this month's pages.",
      ],
    },
    {
      key: "year",
      href: "/year",
      icon: "year",
      title: "My Year",
      body: "Your whole year in one view. There is nothing to fill in here: it gathers what you do in the other rooms.",
      points: [
        "Settling in, your year in numbers, and your Becoming Compass.",
        "Month by month: your one thing, Book Club, your one action, your notes and your posts.",
        "What you shared at the Table and on the Celebration Wall.",
      ],
    },
    {
      key: "table",
      href: "/table",
      icon: "table",
      title: "The Table",
      body: "Questions, wins and support with the other women, in six rooms.",
      points: [
        "Share with the Table: choose the room, and add a photo if you like.",
        "Post without my name: the other women see your words, not your name. Leah still sees it, so she can care for you.",
        "Reply to anyone, or answer with one tap: I've been there, Celebrate, Holding you.",
        "Edit or delete your own posts and replies anytime.",
      ],
    },
    {
      key: "beside",
      href: "/table",
      icon: "heart",
      title: "Beside the Table",
      body: "Three more things live next to the conversation.",
      points: [
        "This week's question from Leah.",
        "Your Becoming Buddy: the woman Leah has paired you with. Send her a note from here.",
        "Ask me about: what each woman is glad to be asked.",
      ],
    },
    {
      key: "wall",
      href: "/wall",
      icon: "wall",
      title: "The Celebration Wall",
      body: "Vision boards, gratitude and progress, cheered on by the group.",
      points: [
        "Add to the Celebration Wall: a vision board photo, a gratitude, or a bit of progress.",
        "Love this cheers another woman on.",
        "Delete anything of yours whenever you like.",
      ],
    },
    {
      key: "book",
      href: "/book-club",
      icon: "book",
      title: "Book Club",
      body: "One book a month and one action, if you want it.",
      points: [
        "Count me in this month, then Add Book Club to my calendar. Leave it off and your calendar stays light.",
        "My one action from this book: write it, and share it on the action board if you like.",
        "The companion guide, the action board, and the 2027 shelf of all twelve books.",
      ],
    },
    {
      key: "meet",
      href: "/meet",
      icon: "meet",
      title: "Meet the Twenty",
      body: "Get to know each other fast.",
      points: [
        "The charts fill in as everyone answers Get to Know Me: birthdays, where we live, favorite candy and more.",
        "Every woman has her own card. Open one to read her answers.",
        "Send her a note from her card. It reaches her by email.",
      ],
    },
  ];
  stops.push(roomStop());
  if (who.hasLine ?? who.level === "concierge") stops.push(lineStop(who));
  if (who.group) stops.push(groupStop(who.group));
  if (who.hasCourses) {
    stops.push({
      key: "courses",
      href: "/courses",
      icon: "course",
      title: "Courses",
      body: "Courses Leah has opened for you, lesson by lesson.",
      points: [
        "Each course shows how far along you are, and opens at your next lesson.",
        "In a lesson: the video, the words, and anything to download.",
        "Mark a lesson done to move to the next one. Your place is saved.",
      ],
    });
  }
  stops.push({
    key: "me",
    href: "/me",
    icon: "me",
    title: "Get to Know Me",
    body: "Your answers, your photo and your settings.",
    points: [
      "Answer what you like and skip the rest. Your hardest part is shared without your name unless you untick it.",
      "Your photo, your time zone and your email.",
      "Emails I'd like: turn each kind of email on or off.",
      "Change my password, and Download my notes and posts.",
    ],
  });
  stops.push({
    key: "done",
    href: "/",
    icon: "check",
    title: "That's every room.",
    body: "Start wherever feels right. Nothing here is due.",
    points: [
      "On a phone, More at the bottom opens the rooms that don't fit on the bar.",
      "Privacy and Sign out are at the foot of every page.",
      "Take this tour again anytime from Get to Know Me.",
    ],
  });
  return stops;
}

function clientTour(who: TourWho): TourStop[] {
  const extras = [...(who.hasLine ? [lineStop(who)] : []), ...(who.group ? [groupStop(who.group)] : [])];
  const stops: TourStop[] = [
    {
      key: "hello",
      href: "/courses",
      icon: "spark",
      title: `Welcome in, ${who.firstName}.`,
      body: extras.length
        ? "Your work with Leah lives here, in one private place. Here is a look around, and what you can do in each part."
        : "Your courses with Leah live here: every lesson, video and download in one private place. Here is a look around, and what you can do in each part.",
    },
    {
      key: "courses",
      href: "/courses",
      icon: "course",
      title: "My Courses",
      body: "Every course Leah has opened for you.",
      points: [
        "Each course shows how far along you are.",
        "Pick up where you left off opens your next lesson.",
        "Open a course to see all of its lessons, and start with any of them.",
      ],
    },
    {
      key: "lesson",
      href: "/courses",
      icon: "play",
      title: "Inside a lesson",
      body: "Each lesson has everything on one page.",
      points: [
        "Watch the video and read along.",
        "To download: any workbook or slides for the lesson.",
        "Mark the lesson done and it takes you to the next one. It's just for you, and you can undo it.",
      ],
    },
    roomStop(),
    ...extras,
    {
      key: "account",
      href: "/account",
      icon: "me",
      title: "My Account",
      body: "Your username is your email.",
      points: ["Change your password here anytime.", "To change your email, write to Leah.", "Take the tour again whenever you like."],
    },
    {
      key: "done",
      href: "/courses",
      icon: "check",
      title: "That's everything.",
      body: "Start wherever feels right. Your place is always saved.",
      points: ["On a phone, the bar at the bottom takes you everywhere.", "Privacy and Sign out are at the foot of every page."],
    },
  ];
  return stops;
}

function deskTour(who: TourWho): TourStop[] {
  const stops: TourStop[] = [
    {
      key: "hello",
      href: "/desk",
      icon: "spark",
      title: who.team ? `Welcome to the team, ${who.firstName}.` : `Welcome in, ${who.firstName}.`,
      body: who.team
        ? "Here is a look at the rooms you'll help with, and what you can do in each. The private lines, notes shared with Leah, and the names on posts made without a name stay Leah's alone."
        : "Here is a look at the rooms that are yours to run, and what you can do in each. Everything the women see is in the menu too, so you can walk through it as they do.",
    },
    {
      key: "desk",
      href: "/desk",
      icon: "desk",
      title: "Leah's Desk",
      body: "Where the Lounge is run. The quick actions at the top do most of it.",
      points: [
        "Upload a Blueprint: her PDF, scores, statement, true north and word, with an email to tell her.",
        "Post this month's note and Post this week's question.",
        "This Week from Leah, at the top: the year's Monday notes. Change any week, or swap two.",
        "Add to the Library.",
        "Set session dates and links: the join link, the replay, the theme, the book and the pages.",
      ],
    },
    {
      key: "care",
      href: "/desk",
      icon: "heart",
      title: "Caring for the women",
      body: "Further down the Desk is everything for looking after them.",
      points: [
        "Who might love a note from you: anyone away two weeks or more, with Send a note.",
        "Birthdays this week, and Hold in My Heart.",
        "Becoming Buddies: make the pairs.",
        "Friday summary: add your note, and preview it as any woman will get it.",
        who.team ? "Members and The Library: add a woman, and edit or hide anything." : "Notes shared with you, Members, and The Library to edit or hide anything.",
      ],
    },
    {
      key: "women",
      href: "/desk/women",
      icon: "progress",
      title: "Everyone's year",
      body: "Every woman at a glance: who has settled in, chosen a one thing, joined Book Club, and stopped by this week.",
      points: [
        "Filter by level, or by Might love a note.",
        "Each name opens her whole year.",
        who.team ? "From her year: Send her a note, and Her Get to Know Me." : "From her year: Send her a note, Her Get to Know Me, Her room and Your private line.",
      ],
    },
    {
      key: "courses",
      href: "/desk/courses",
      icon: "course",
      title: "Courses",
      body: "Build a course lesson by lesson, then choose who gets it.",
      points: [
        "Start a new course, then add each lesson: a video, words and files.",
        "Who gets it: whole levels, or people one by one.",
        "Publish the course when it's ready. Drafts stay private until then.",
        "How everyone is doing shows each person's place.",
      ],
    },
    {
      key: "people",
      href: "/desk/people",
      icon: "people",
      title: "People and invitations",
      body: "Everyone you've added, and how they come in.",
      points: [
        "Invite people: one per line, or paste rows straight from the member list.",
        "Each line says whether her invitation was delivered and whether she has come in.",
        "Worth a look appears at the top when an invitation came back or someone is in twice.",
        "Resend invitation, Copy join link, and Coaching and groups for each person.",
        who.team ? "Your groups: start one, rename it or close it." : "Your groups and Your team: start a group, or add someone to your team.",
      ],
    },
    {
      key: "tending",
      href: "/table",
      icon: "table",
      title: "At the Table and the Wall",
      body: "Everything the women see is in your menu too. In their rooms you have a few tools of your own.",
      points: ["At the Table: Pin, Hide or Remove any post or reply.", "On the Celebration Wall: Hide or Remove.", "Hidden posts wait under Moderation on the Desk, so you can bring them back."],
    },
  ];
  if (!who.team) {
    stops.push({
      key: "lines",
      href: "/private",
      icon: "letter",
      title: "Private lines",
      body: "A private thread with each Concierge Year woman and each person you coach one on one. Only you and each of them can read it.",
      points: ["A number shows who is waiting to hear from you.", "Your reply promise tells them when to expect you."],
    });
    stops.push({
      key: "rooms",
      href: "/rooms",
      icon: "room",
      title: "Rooms",
      body: "Every woman has her own room with you.",
      points: [
        "Add a plan, a worksheet, a video, or Something for her to work on.",
        "Share with several women puts one thing into many rooms at once.",
        "See her answers, her work, and what she has ticked done.",
      ],
    });
  }
  stops.push({
    key: "done",
    href: "/desk",
    icon: "check",
    title: "That's the whole Desk.",
    body: "Start wherever you like.",
    points: ["On a phone, More at the bottom opens everything that doesn't fit on the bar.", "Take this tour again anytime from Get to Know Me."],
  });
  return stops;
}
