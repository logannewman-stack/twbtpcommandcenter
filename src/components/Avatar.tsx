/* eslint-disable @next/next/no-img-element */
type Props = {
  initials: string;
  photoUrl?: string | null;
  size?: "sm" | "md" | "lg" | "xl";
  tone?: "blush" | "gold" | "anon";
  /** A name, so each woman keeps the same soft color everywhere. */
  tint?: string;
};

const TINTS = ["blush", "honey", "sage", "mist", "sand"] as const;
function tintFor(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length];
}

/** Photo or initials. Initials are decorative next to a visible name. */
export function Avatar({ initials, photoUrl, size = "md", tone = "blush", tint }: Props) {
  const cls = `avatar${size === "sm" ? " avatar--sm" : size === "lg" ? " avatar--lg" : size === "xl" ? " avatar--xl" : ""}${tone === "gold" ? " avatar--gold" : tone === "anon" ? " avatar--anon" : ""}${tint && tone === "blush" ? ` avatar--${tintFor(tint)}` : ""}`;
  if (photoUrl) return <img className={cls} src={photoUrl} alt="" loading="lazy" />;
  return (
    <span className={cls} aria-hidden="true">
      {initials}
    </span>
  );
}
