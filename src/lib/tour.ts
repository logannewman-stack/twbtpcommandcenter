// The walkthrough: one short stop per room, in the order of the menu. Each stop opens its room
// behind the card, so she sees the real thing while she reads about it. Pure, so it can be tested.
// Copy rules apply: no dashes or hyphens, no "AI", nothing that scolds.

import type { IconName } from "@/components/Icons";

export type TourStop = { key: string; href: string; icon: IconName; title: string; body: string };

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
  };
}

function roomStop(): TourStop {
  return {
    key: "room",
    href: "/room",
    icon: "room",
    title: "My Room",
    body: "A room of your own with Leah. Plans, worksheets and videos she shares with you land here, with a Done box on anything to work on. Only you and Leah can see it.",
  };
}

function groupStop(group: { id: string; name: string }): TourStop {
  return {
    key: "group",
    href: `/groups/${group.id}`,
    icon: "people",
    title: group.name,
    body: "Your group's own table. Only the people in it can read what's shared here. Bring a question, a win, or what you're working through.",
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
      body: "This is where your year lives: your Blueprint, the calendar, every guide, and the women walking it with you. Here is a quick look around. Take what you need. Leave the rest.",
    },
    {
      key: "welcome",
      href: "/",
      icon: "home",
      title: "Welcome",
      body: "Your month at a glance: the next Friday session with its join button, this month's theme and Blueprint pages, and a note from Leah. Pick your one thing for the month here.",
    },
    {
      key: "library",
      href: "/library",
      icon: "library",
      title: "The Library",
      body:
        who.level === "becoming"
          ? "Every guide and workbook for the year, ready to open or print. Your own Blueprint sits at the top, and a gold dot marks anything new since your last visit."
          : "Every guide and workbook for the year, plus your practice tools, ready to open or print. Your own Blueprint sits at the top, and a gold dot marks anything new.",
    },
    {
      key: "blueprint",
      href: "/blueprint",
      icon: "blueprint",
      title: "My Blueprint",
      body: "Your Becoming Statement, your Compass, your true north and this month's pages. Your notes stay yours unless you tick Share with Leah.",
    },
    {
      key: "year",
      href: "/year",
      icon: "year",
      title: "My Year",
      body: "Your whole year in one place, month by month: your one thing, your Book Club action, your notes, and what you shared.",
    },
    {
      key: "table",
      href: "/table",
      icon: "table",
      title: "The Table",
      body: "Questions, wins and support, in six rooms. Post without your name whenever you like: the group sees your words, not your name.",
    },
    {
      key: "wall",
      href: "/wall",
      icon: "wall",
      title: "The Celebration Wall",
      body: "Vision boards, gratitude and small wins, cheered on by the group. A photo from your phone is all it takes.",
    },
    {
      key: "book",
      href: "/book-club",
      icon: "book",
      title: "Book Club",
      body: "One book, one action, if you want it. Count me in adds the Book Club to your calendar; leave it off and your calendar stays light.",
    },
    {
      key: "meet",
      href: "/meet",
      icon: "meet",
      title: "Meet the Twenty",
      body: "Get to know each other fast. The charts fill in as everyone answers Get to Know Me, and each woman has her own card.",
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
      body: "Courses Leah has opened for you, lesson by lesson. Your place is saved, so you can pick up where you left off.",
    });
  }
  stops.push({
    key: "me",
    href: "/me",
    icon: "me",
    title: "Get to Know Me",
    body: "Your answers, your photo, and which emails you get. Need a breather? Take a quiet week and everything waits until Monday. You can take this tour again from here anytime.",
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
        ? "Your work with Leah lives here, in one private place. Here is a quick look around."
        : "Your courses with Leah live here: every lesson, video and download in one private place. Here is a quick look around.",
    },
    {
      key: "courses",
      href: "/courses",
      icon: "course",
      title: "My Courses",
      body: "Each course shows where you are. Pick up where you left off opens your next lesson.",
    },
    {
      key: "lesson",
      href: "/courses",
      icon: "play",
      title: "Inside a lesson",
      body: "Watch the video, read along, and download any workbook or slides. Tap I've finished this lesson when you're ready; it's just for you.",
    },
    roomStop(),
    ...extras,
    {
      key: "account",
      href: "/account",
      icon: "me",
      title: "My Account",
      body: "Your username is your email. Change your password here anytime, and take this tour again whenever you like.",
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
        ? "Here is a quick look at the rooms you'll help with. The private lines, notes shared with Leah, and the names on posts made without a name stay Leah's alone."
        : "Here is a quick look at the rooms that are yours to run. Everything the women see is in the menu too, so you can walk through it as they do.",
    },
    {
      key: "desk",
      href: "/desk",
      icon: "desk",
      title: "Leah's Desk",
      body: "Upload a Blueprint, post the month's note and the week's question, add to the Library, set session dates and links, and see who might love a note.",
    },
    {
      key: "women",
      href: "/desk/women",
      icon: "progress",
      title: "Everyone's year",
      body: "All twenty at a glance: who has settled in, chosen a one thing, joined Book Club, and stopped by this week. Each name opens her whole year.",
    },
    {
      key: "courses",
      href: "/desk/courses",
      icon: "course",
      title: "Courses",
      body: "Build a course lesson by lesson with a video, words and files, then choose who gets it. Drafts stay private until you publish.",
    },
    {
      key: "people",
      href: "/desk/people",
      icon: "people",
      title: "People and invitations",
      body: "Invite many people at once, or paste rows straight from the member list: each woman comes in at her own level. Your groups and your team live here too.",
    },
  ];
  if (!who.team) {
    stops.push({
      key: "lines",
      href: "/private",
      icon: "letter",
      title: "Private lines",
      body: "A private thread with each Concierge Year woman and each person you coach one on one. Only you and each of them can read it.",
    });
    stops.push({
      key: "rooms",
      href: "/rooms",
      icon: "room",
      title: "Rooms",
      body: "Every woman has her own room with you. Add a plan, a worksheet, a video or something for her to work on, and see her answers, her work and what she's ticked done.",
    });
  }
  return stops;
}
