import Link from "next/link";
import { Suspense } from "react";
import { homeFor, requireMember } from "@/lib/auth";
import { courseCountFor } from "@/lib/data/courses";
import { nextSession } from "@/lib/data/program-data";
import { allGroups, groupsFor } from "@/lib/data/groups";
import { privateLineUnread } from "@/lib/data/private-line";
import { roomUnread } from "@/lib/data/rooms";
import { signedUrl } from "@/lib/storage";
import { env } from "@/lib/env";
import { PERSONAS } from "@/lib/preview";
import { formatDayLong, formatTimeRange, now, zonedParts } from "@/lib/time";
import { fullName, hasPrivateLine, initials } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import type { IconName } from "@/components/Icons";
import { BottomBar, MeLink, SideNav } from "@/components/Nav";
import { PreviewBar } from "@/components/PreviewBar";
import { Tour } from "@/components/Tour";
import { tourFor, tourOffer, tourOfferWords } from "@/lib/tour";
import { Toaster } from "@/components/Toaster";
import { signOut } from "@/app/actions/auth";
import { DOWNLOAD_ONLY_AT, phaseFor } from "@/lib/lifecycle";
import { KeepPage } from "./KeepPage";

export default async function LoungeLayout({ children }: { children: React.ReactNode }) {
  // Course clients come in too; each Lounge page turns them away on its own (see requireMember).
  const me = await requireMember({ clients: true });
  const isClient = me.role === "client";
  const photo = me.photo_path ? await signedUrl(me.photo_path) : null;
  const isAdmin = me.role === "admin";
  const displayName = [me.honorific, fullName(me)].filter(Boolean).join(" ");
  const next = await nextSession(now());
  const phase = phaseFor(me, now());

  // Her room, courses, the private line with Leah (The Concierge Year and coaching; Leah sees all of them),
  // and any groups she's in.
  const extra: { href: string; label: string; icon: IconName; count?: number }[] = [];
  // Her own room with Leah, first; Leah sees every room. Leah's team doesn't.
  if (!isAdmin) extra.push({ href: "/room", label: "My Room", icon: "room", count: await roomUnread(me) });
  if (isAdmin && !me.team) extra.push({ href: "/rooms", label: "Rooms", icon: "room", count: await roomUnread(me) });
  const hasCourses = me.role === "member" && (await courseCountFor(me)) > 0;
  if (hasCourses) {
    extra.push({ href: "/courses", label: "Courses", icon: "course" });
  }
  const hasLine = hasPrivateLine(me);
  if (hasLine || (isAdmin && !me.team)) {
    const unread = await privateLineUnread(me);
    extra.push({ href: "/private", label: isAdmin ? "Private lines" : "My line to Leah", icon: "letter", count: unread });
  }
  // Anyone who has never taken the tour is asked, as the page opens, whether she'd like it. The
  // real clock, not the preview's day, because that is what the last ask was stamped with.
  const offer = phase === "open" ? tourOffer(me, new Date()) : null;
  const groups = isAdmin ? [] : await groupsFor(me);
  for (const g of groups) extra.push({ href: `/groups/${g.id}`, label: g.name, icon: "people", count: g.unread });
  if (isAdmin && (await allGroups()).length) extra.push({ href: "/groups", label: "Groups", icon: "people" });

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Skip to the page
      </a>
      <aside className="side">
        <Link href={homeFor(me)} className="brand">
          <div className="eyebrow">Leah Roling Coaching</div>
          <div className="name">{isClient ? "Courses with Leah" : <>The Owners&rsquo; Lounge</>}</div>
          <div className="sub">The Woman Behind the Practice</div>
        </Link>
        {phase !== "download_only" && <SideNav isAdmin={isAdmin} extra={extra} client={isClient} />}
        {next && phase !== "download_only" && !isClient && (
          <Link href="/" className="side-next">
            <div className="k">Next gathering</div>
            <div className="v">{formatDayLong(next.session_at, me.time_zone).replace(/^\w+, /, "")}</div>
            <div className="w">{formatTimeRange(next.session_at, next.session_minutes, me.time_zone)}</div>
          </Link>
        )}
        <MeLink href={isClient ? "/account" : "/me"}>
          <Avatar initials={initials(me)} photoUrl={photo} tone="gold" />
          <span>
            <span className="who" style={{ display: "block" }}>
              {displayName}
            </span>
            <span className="what">{isClient ? "Your account" : "Get to Know Me and settings"}</span>
          </span>
        </MeLink>
      </aside>

      <div>
        <header className="mobile-top">
          <Link href={homeFor(me)} className="brand-mini">
            <span className="monogram" aria-hidden="true">
              {isClient ? "LR" : "OL"}
            </span>
            {isClient ? "Courses with Leah" : <>The Owners&rsquo; Lounge</>}
          </Link>
          <Link
            href={isClient ? "/account" : "/me"}
            style={{ display: "inline-flex", minHeight: 44, alignItems: "center", textDecoration: "none" }}
          >
            <Avatar initials={initials(me)} photoUrl={photo} size="sm" tone="gold" />
            <span className="sr-only">{isClient ? "Your account" : "Get to Know Me and settings"}</span>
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
      {phase !== "download_only" && <BottomBar isAdmin={isAdmin} extra={extra} client={isClient} />}
      {phase !== "download_only" && (
        <Suspense>
          <Tour
            stops={tourFor({
              role: me.role,
              team: me.team,
              level: me.level,
              firstName: me.first_name,
              hasCourses,
              hasLine,
              group: groups[0] ? { id: groups[0].id, name: groups[0].name } : undefined,
            })}
            offer={offer}
            words={tourOfferWords(offer ?? "first", { role: me.role, firstName: me.first_name })}
          />
        </Suspense>
      )}
      <Toaster />
    </div>
  );
}
