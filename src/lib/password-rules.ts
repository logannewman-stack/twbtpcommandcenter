// Rules for a new password. No server code here, so the sign in forms can use them too.

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 200;

/** What's wrong with a new password, in plain words, or null when it is fine. */
export function passwordProblem(password: string, email?: string): string | null {
  if (password.length < PASSWORD_MIN) return `Please use at least ${PASSWORD_MIN} characters.`;
  if (password.length > PASSWORD_MAX) return "That password is longer than we can keep. Please use a shorter one.";
  if (email && password.trim().toLowerCase() === email.trim().toLowerCase()) return "Please choose something other than your email address.";
  if (/^(.)\1+$/.test(password)) return "Please choose something harder to guess.";
  if (COMMON.has(password.toLowerCase())) return "That one is too easy to guess. Please choose another.";
  return null;
}

const COMMON = new Set([
  "password", "password1", "password12", "password123", "12345678", "123456789", "1234567890", "qwertyui", "qwerty123",
  "iloveyou", "welcome1", "welcome123", "letmein1", "abcdefgh", "abc12345", "11111111", "00000000", "sunshine",
  "princess", "football", "baseball", "dentist1", "dentistry", "lounge123", "owners123",
]);
