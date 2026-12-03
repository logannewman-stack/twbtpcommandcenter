import Link from "next/link";
import { Suspense } from "react";
import { requireMember } from "@/lib/auth";
import { nextSession } from "@/lib/data/program-data";
import { privateLineUnread } from "@/lib/data/private-line";
import { signedUrl } from "@/lib/storage";
import { env } from "@/lib/env";
import { PERSONAS } from "@/lib/preview";
import { formatDayLong, formatTimeRange, now, zonedParts } from "@/lib/time";
import { fullName, initials } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import type { IconName } from "@/components/Icons";
import { BottomBar, MeLink, SideNav } from "@/components/Nav";
import { PreviewBar } from "@/components/PreviewBar";
import { Toaster } from "@/components/Toaster";
import { signOut } from "@/app/actions/auth";
import { DOWNLOAD_ONLY_AT, phaseFor } from "@/lib/lifecycle";
import { KeepPage } from "./KeepPage";

export default async function LoungeLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMember();
  const photo = me.photo_path ? await signedUrl(me.photo_path) : null;
  const isAdmin = me.role === "admin";
  const displayName = [me.honorific, fullName(me)].filter(Boolean).join(" ");
  const next = await nextSession(now());
  const phase = phaseFor(me, now());

  // The Concierge Year's private line with Leah (and Leah's view of all of them).
  const extra: { href: string; label: string; icon: IconName; count?: number }[] = [];
  if (me.level === "concierge" || isAdmin) {
    const unread = await privateLineUnread(me);
    extra.push({ href: "/private", label: isAdmin ? "Private lines" : "My line to Leah", icon: "letter", count: unread });
  }

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Skip to the page
      </a>
      <aside className="side">
        <Link href="/" className="brand">
          <div className="eyebrow">Leah Roling Coaching</div>
          <div className="name">The Owners&rsquo; Lounge</div>
          <div className="sub">The Woman Behind the Practice · 2027</div>
        </Link>
        {phase !== "download_only" && <SideNav isAdmin={isAdmin} extra={extra} />}
        {next && phase !== "download_only" && (
          <Link href="/" className="side-next">
            <div className="k">Next gathering</div>
            <div className="v">{formatDayLong(next.session_at, me.time_zone).replace(/^\w+, /, "")}</div>
            <div className="w">{formatTimeRange(next.session_at, next.session_minutes, me.time_zone)}</div>
          </Link>
        )}
        <MeLink>
          <Avatar initials={initials(me)} photoUrl={photo} tone="gold" />
          <span>
            <span className="who" style={{ display: "block" }}>
              {displayName}
            </span>
            <span className="what">Get to Know Me and settings</span>
          </span>
        </MeLink>
      </aside>

      <div>
        <header className="mobile-top">
          <Link href="/" className="brand-mini">
            <span className="monogram" aria-hidden="true">
              OL
            </span>
            The Owners&rsquo; Lounge
          </Link>
          <Link href="/me" aria-label="Get to Know Me and settings" style={{ display: "inline-flex", minHeight: 44, alignItems: "center" }}>
            <Avatar initials={initials(me)} photoUrl={photo} size="sm" tone="gold" />
          </Link>
        </header>
        <main id="main" className="main" tabIndex={-1}>
          {env.demo && (
            <Suspense>
              <PreviewBar
                current={PERSONAS.find((p) => p.email === me.email.toLowerCase())?.key ?? ""}
                day={`${formatDayLong(now(), me.time_zone)}, ${zonedParts(now(), me.time_zone).year}`}
              />
            </Suspense>
          )}
          {phase === "read_only" && (
            <p className="notice notice--year" style={{ marginBottom: 18 }}>
              Your year has wrapped. Everything here is yours to look through and download until{" "}
              {formatDayLong(new Date(DOWNLOAD_ONLY_AT.getTime() - 86_400_000), me.time_zone).replace(/^\w+, /, "")}. After that, your Blueprint, notes and Library stay ready to download.
            </p>
          )}
          {phase === "download_only" ? <KeepPage me={me} /> : children}
          <footer className="footer">
            <span>Leah Roling Coaching · The Woman Behind the Practice · 2027</span>
            <Link href="/privacy">Privacy</Link>
            {!env.demo && (
              <form action={signOut}>
                <button type="submit">Sign out</button>
              </form>
            )}
          </footer>
        </main>
      </div>
      {phase !== "download_only" && <BottomBar isAdmin={isAdmin} extra={extra} />}
      <Toaster />
    </div>
  );
}
