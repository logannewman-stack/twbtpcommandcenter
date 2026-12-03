/* eslint-disable @next/next/no-img-element */
type Props = {
  initials: string;
  photoUrl?: string | null;
  size?: "sm" | "md" | "lg";
  tone?: "blush" | "gold" | "anon";
};

/** Photo or initials. Initials are decorative next to a visible name. */
export function Avatar({ initials, photoUrl, size = "md", tone = "blush" }: Props) {
  const cls = `avatar${size === "sm" ? " avatar--sm" : size === "lg" ? " avatar--lg" : ""}${tone === "gold" ? " avatar--gold" : tone === "anon" ? " avatar--anon" : ""}`;
  if (photoUrl) return <img className={cls} src={photoUrl} alt="" loading="lazy" />;
  return (
    <span className={cls} aria-hidden="true">
      {initials}
    </span>
  );
}
