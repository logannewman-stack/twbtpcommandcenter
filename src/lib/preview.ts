// Preview mode's people. While the Lounge has no real database (see env.demo), anyone can come in
// and look around as one of these sample women, or as Leah, and switch between them from the bar
// at the top. Shared by the server and the preview bar, so nothing here may be secret.

export const PREVIEW_COOKIE = "lounge_preview_as";

/** Leah's stand in account in the preview. Real admin emails never go into the preview database. */
export const PREVIEW_ADMIN_EMAIL = "leah@example.com";
/** A stand in for someone on Leah's team. */
export const PREVIEW_TEAM = "Sam Rivers <sam.team@example.com>";

export type Persona = { key: string; name: string; email: string; what: string };

export const PERSONAS: Persona[] = [
  { key: "jenna", name: "Jenna", email: "jenna.morales@example.com", what: "The Leadership Legacy" },
  { key: "maria", name: "Maria", email: "maria.santos@example.com", what: "The Becoming Year" },
  { key: "priya", name: "Priya", email: "priya.shah@example.com", what: "The Concierge Year" },
  { key: "kelly", name: "Kelly", email: "kelly.hart@example.com", what: "A course and coaching client, in a group, not in the Lounge" },
  { key: "sam", name: "Sam", email: "sam.team@example.com", what: "On Leah's team: the Desk, without private lines" },
  // Leah stays last: the preview falls back to her account.
  { key: "leah", name: "Leah", email: PREVIEW_ADMIN_EMAIL, what: "Leah's view, with Leah's Desk" },
];

export function personaFor(key: string | undefined | null): Persona {
  return PERSONAS.find((p) => p.key === key) ?? PERSONAS[0];
}
