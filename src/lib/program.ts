// The 2027 program: dates, themes, books, Blueprint page map, capacities, rooms and choices.
// The months table in the database is seeded from here; Leah edits dates and links in Leah's Desk.

export const PROGRAM_YEAR = 2027;
export const PROGRAM_NAME = "The Woman Behind the Practice";
export const PROGRAM_TZ = "America/Chicago";

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

export type BlueprintPage = { title: string; page: number };

export type ProgramMonth = {
  month: number;
  theme: string;
  themeTitle: string;
  oneLine: string;
  sessionDay: number; // day of the month, noon Central
  book: string;
  bookAuthor: string | null;
  bonusBook: string | null;
  blueprintPages: BlueprintPage[];
};

// Page numbers are physical pages in the 65 page master Blueprint PDF.
export const PROGRAM_MONTHS: ProgramMonth[] = [
  {
    month: 1, theme: "The Woman Behind the Practice", themeTitle: "The Woman Behind the Practice",
    oneLine: "January is about identity: who you are becoming, not only what you do.", sessionDay: 15,
    book: "The Big Leap", bookAuthor: "Gay Hendricks", bonusBook: "The Untethered Soul",
    blueprintPages: [
      { title: "Identity: Who You Are", page: 15 },
      { title: "My Identity Directives", page: 16 },
      { title: "Identity Override", page: 17 },
      { title: "My Clarity Words", page: 18 },
    ],
  },
  {
    month: 2, theme: "Energy", themeTitle: "Energy: Having Something Left for Yourself",
    oneLine: "February is about energy: having something left for yourself.", sessionDay: 19,
    book: "Energy Leadership", bookAuthor: "Bruce D. Schneider", bonusBook: "Breath",
    blueprintPages: [
      { title: "The Energy Equation", page: 19 },
      { title: "Thoughts: The STEAR Model", page: 20 },
      { title: "Body: Your MEDS Rx", page: 21 },
      { title: "Environment and Spirit", page: 22 },
    ],
  },
  {
    month: 3, theme: "Emotions", themeTitle: "Emotions: Feeling Better No Matter What",
    oneLine: "March is about emotions: feeling better no matter what.", sessionDay: 26,
    book: "Permission to Feel", bookAuthor: "Marc Brackett", bonusBook: "The Body Keeps the Score",
    blueprintPages: [
      { title: "Emotions: RAP", page: 23 },
      { title: "Buffering: What I Reach For", page: 24 },
    ],
  },
  {
    month: 4, theme: "Time", themeTitle: "Time: Making Room for Your Life",
    oneLine: "April is about time: making room for your life.", sessionDay: 16,
    book: "Four Thousand Weeks", bookAuthor: "Oliver Burkeman", bonusBook: null,
    blueprintPages: [
      { title: "Your Relationship With Time", page: 28 },
      { title: "Lose Less. Slow It Down. Create More.", page: 29 },
    ],
  },
  {
    month: 5, theme: "Decisions", themeTitle: "Decisions: Trusting Yourself",
    oneLine: "May is about decisions: trusting yourself.", sessionDay: 21,
    book: "Decisive", bookAuthor: "Chip Heath and Dan Heath", bonusBook: null,
    blueprintPages: [
      { title: "The Decisions That Shaped You", page: 30 },
      { title: "Paying Down Decision Debt", page: 31 },
    ],
  },
  {
    month: 6, theme: "Relationships", themeTitle: "Relationships: Loving Without Losing Yourself",
    oneLine: "June is about relationships: loving without losing yourself.", sessionDay: 18,
    book: "Loving What Is", bookAuthor: "Byron Katie", bonusBook: "8 Rules of Love",
    blueprintPages: [
      { title: "Expectations and Manuals", page: 32 },
      { title: "The Person I Keep Thinking About", page: 33 },
      { title: "Speaking and Hearing Well", page: 35 },
      { title: "Forgiveness and Trust", page: 36 },
    ],
  },
  {
    month: 7, theme: "Courage", themeTitle: "Courage: Becoming More of Yourself",
    oneLine: "July is about courage: becoming more of yourself.", sessionDay: 16,
    book: "The Magic of Surrender", bookAuthor: "Kute Blackson", bonusBook: null,
    blueprintPages: [
      { title: "The Beliefs Running the Program", page: 40 },
      { title: "Fear Has Three Pains", page: 41 },
      { title: "Deciding Before the Evidence", page: 42 },
    ],
  },
  {
    month: 8, theme: "Leadership", themeTitle: "Leadership: Leading Without Carrying Everything",
    oneLine: "August is about leadership: leading without carrying everything.", sessionDay: 20,
    book: "The Energy Bus", bookAuthor: "Jon Gordon",
    bonusBook: "Replaceable; The 21 Irrefutable Laws of Leadership",
    blueprintPages: [
      { title: "Leading Yourself First", page: 43 },
      { title: "The Ten Leadership Lifts", page: 44 },
      { title: "Lift Practice Log", page: 45 },
      { title: "Handing It Off", page: 46 },
    ],
  },
  {
    month: 9, theme: "Connection", themeTitle: "Connection: Being Present for Your Own Life",
    oneLine: "September is about connection: being present for your own life.", sessionDay: 17,
    book: "Atlas of the Heart", bookAuthor: "Brené Brown", bonusBook: null,
    blueprintPages: [
      { title: "The People Closest to You", page: 47 },
      { title: "Unconditional Love", page: 48 },
      { title: "Choosing Love", page: 49 },
      { title: "Boundaries, Not Threats", page: 50 },
      { title: "Present for Your Own Life", page: 51 },
    ],
  },
  {
    month: 10, theme: "Confidence", themeTitle: "Confidence: Having Your Own Back",
    oneLine: "October is about confidence: having your own back.", sessionDay: 15,
    book: "The Confidence Code", bookAuthor: "Katty Kay and Claire Shipman", bonusBook: null,
    blueprintPages: [
      { title: "Give Yourself a Chance", page: 55 },
      { title: "Where Confidence Lives", page: 56 },
      { title: "Dare a Day", page: 57 },
    ],
  },
  {
    month: 11, theme: "Purpose", themeTitle: "Purpose: Living What Matters",
    oneLine: "November is about purpose: living what matters.", sessionDay: 19,
    book: "The Go-Giver", bookAuthor: "Bob Burg and John David Mann", bonusBook: null,
    blueprintPages: [
      { title: "What Matters to You", page: 58 },
      { title: "My Purpose Statement", page: 59 },
      { title: "Minutes and Moments", page: 60 },
    ],
  },
  {
    month: 12, theme: "Integration", themeTitle: "Integration: The Life You're Learning to Love",
    oneLine: "December is about integration: the life you’re learning to love.", sessionDay: 17,
    book: "Bending Reality", bookAuthor: null, bonusBook: null,
    blueprintPages: [
      { title: "Looking Back on 2027", page: 61 },
      { title: "The Woman You've Become", page: 62 },
      { title: "Embarking Into 2028", page: 63 },
    ],
  },
];

export const COMPASS_PAGE = 2;

export const WORKSHOP = {
  date: "2027-09-23",
  title: "The Woman Behind the Practice at Pier Sixty-Six",
  place: "Pier Sixty-Six, Fort Lauderdale",
  startLocal: "09:00",
  endLocal: "17:00",
  tz: "America/New_York",
};

// Seasons: Season One is January to March, and so on.
export const SEASON_NAMES = ["Season One", "Season Two", "Season Three", "Season Four"] as const;
export function seasonOf(month: number): number {
  return Math.floor((month - 1) / 3) + 1;
}

// Capacities -----------------------------------------------------------------------------------

export const CAPACITIES = [
  { key: "energy", label: "Energy", full: "Energy Capacity", line: "Having something left for yourself." },
  { key: "emotional", label: "Emotional", full: "Emotional Capacity", line: "Feeling better no matter what." },
  { key: "decision", label: "Decision", full: "Decision Capacity", line: "Trusting yourself." },
  { key: "leadership", label: "Leadership", full: "Leadership Capacity", line: "Leading without feeling responsible for everything." },
  { key: "relationship", label: "Relationship", full: "Relationship Capacity", line: "Loving without losing yourself." },
] as const;
export type CapacityKey = (typeof CAPACITIES)[number]["key"];
export const CAPACITY_KEYS = CAPACITIES.map((c) => c.key) as CapacityKey[];

export function capacity(key: string) {
  return CAPACITIES.find((c) => c.key === key);
}

/** Band names for a capacity score out of 25. */
export function bandFor(score: number): string {
  if (score >= 20) return "Current Strength";
  if (score >= 15) return "Growing Capacity";
  if (score >= 10) return "Feeling Stretched";
  return "Ready for Attention";
}

// Levels -----------------------------------------------------------------------------------------

export const LEVELS = [
  { key: "becoming", label: "The Becoming Year", short: "Becoming Year" },
  { key: "legacy", label: "The Leadership Legacy", short: "Leadership Legacy" },
  { key: "concierge", label: "The Concierge Year", short: "Concierge Year" },
] as const;
export type LevelKey = (typeof LEVELS)[number]["key"];
export function levelLabel(key: string, short = false): string {
  const l = LEVELS.find((x) => x.key === key);
  return l ? (short ? l.short : l.label) : key;
}

export const PAYMENT_PLANS = [
  { key: "full", label: "Paid in full" },
  { key: "3", label: "3 months" },
  { key: "6", label: "6 months" },
  { key: "12", label: "12 months" },
] as const;

// The Table --------------------------------------------------------------------------------------

export const ROOMS = [
  {
    key: "ask", name: "Ask the Table", hint: "Best practices and how do you…",
    prompt: "What would you love to ask the group?", reaction: "I've been there",
  },
  {
    key: "wins", name: "Wins", hint: "Big and small",
    prompt: "What's going well? Big or small, we want to hear it.", reaction: "Celebrate",
  },
  {
    key: "solutions", name: "Practice Solutions", hint: "Team, hiring, systems, marketing",
    prompt: "What's working in your practice, or what are you figuring out?", reaction: "I've been there",
  },
  {
    key: "life", name: "Life and Family", hint: "Kids, partners, the juggle",
    prompt: "What's happening at home?", reaction: "I've been there",
  },
  {
    key: "heart", name: "Hold in My Heart", hint: "Prayer and encouragement",
    prompt: "What can we hold in our hearts for you?", reaction: "Holding you",
  },
  {
    key: "pier", name: "Pier Sixty-Six", hint: "Planning September together",
    prompt: "Flights, roommates, ideas for September…", reaction: "Count me in",
  },
] as const;
export type RoomKey = (typeof ROOMS)[number]["key"];
export function room(key: string) {
  return ROOMS.find((r) => r.key === key);
}
export const WALL_REACTION = "Love this";

// Welcome: your one thing this month --------------------------------------------------------------

export const ONE_THINGS = [
  { key: "strong15", title: "Strong in 15", line: "Fifteen minutes for your body" },
  { key: "joy", title: "The Joy List", line: "Thirty days of joy on purpose" },
  { key: "book", title: "Book Club", line: "" }, // line is this month's book
  { key: "huddle", title: "A huddle idea", line: "One idea for your Monday" },
] as const;

// Get to Know Me choices ---------------------------------------------------------------------------

export const CANDIES = ["Snickers", "Reese's", "Dark chocolate", "Twix", "Kit Kat", "Something else"];
export const ENNEAGRAM = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "not_sure"];
export const LOVE_LANGUAGES = ["Words of affirmation", "Quality time", "Acts of service", "Gifts", "Physical touch"];
export const WHY_DENTISTRY_THEMES = [
  "I loved science",
  "A dentist I admired",
  "Family in dentistry",
  "Wanted to own a business",
  "Helping scared patients",
  "The people",
  "Something else",
];

/** Library groups, in filter order. */
export const LIBRARY_GROUPS = [
  { key: "made_for_you", label: "Made for you" },
  { key: "for_you", label: "For you" },
  { key: "relationships", label: "For your relationships" },
  { key: "practice", label: "For your practice" },
] as const;
