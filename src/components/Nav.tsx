"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "./Icons";

export const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Welcome", icon: "home" },
  { href: "/library", label: "The Library", icon: "library" },
  { href: "/blueprint", label: "My Blueprint", icon: "blueprint" },
  { href: "/year", label: "My Year", icon: "year" },
  { href: "/table", label: "The Table", icon: "table" },
  { href: "/wall", label: "The Celebration Wall", icon: "wall" },
  { href: "/book-club", label: "Book Club", icon: "book" },
  { href: "/meet", label: "Meet the Twenty", icon: "meet" },
];

const YEAR_HREF = "/year";

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  // Leah's Desk and Everyone's year are side by side, so each lights up on its own.
  if (href === "/desk") return pathname === "/desk";
  return pathname === href || pathname.startsWith(`${href}/`);
}

type NavItem = { href: string; label: string; icon: IconName; count?: number };

/** What a course client sees: her courses and her account, nothing of the Lounge. */
const CLIENT_NAV: NavItem[] = [
  { href: "/courses", label: "My Courses", icon: "course" },
  { href: "/account", label: "My Account", icon: "me" },
];

/** Leah's own rooms, below the divider. */
const ADMIN_NAV: NavItem[] = [
  { href: "/desk/women", label: "Everyone's year", icon: "progress" },
  { href: "/desk/courses", label: "Courses", icon: "course" },
  { href: "/desk/people", label: "People and invitations", icon: "people" },
  { href: "/desk", label: "Leah's Desk", icon: "desk" },
];

export function SideNav({ isAdmin, extra, client = false }: { isAdmin: boolean; extra?: NavItem[]; client?: boolean }) {
  const pathname = usePathname();
  if (client) {
    // Her courses, then her line to Leah and her groups if she has them, then her account.
    const items = [CLIENT_NAV[0], ...(extra ?? []), CLIENT_NAV[1]];
    return (
      <nav aria-label="Rooms" className="side-nav">
        {items.map((n) => (
          <Link key={n.href} href={n.href} aria-current={isActive(pathname, n.href) ? "page" : undefined}>
            <Icon name={n.icon} />
            {n.label}
            {n.count ? (
              <span className="count" aria-label={`${n.count} new`}>
                {n.count}
              </span>
            ) : null}
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <nav aria-label="Rooms" className="side-nav">
      {NAV.filter((n) => !(isAdmin && n.href === YEAR_HREF)).map((n) => (
        <Link key={n.href} href={n.href} aria-current={isActive(pathname, n.href) ? "page" : undefined}>
          <Icon name={n.icon} />
          {n.label}
        </Link>
      ))}
      {(extra?.length || isAdmin) && <div className="side-divider" role="separator" />}
      {extra?.map((n) => (
        <Link key={n.href} href={n.href} aria-current={isActive(pathname, n.href) ? "page" : undefined}>
          <Icon name={n.icon} />
          {n.label}
          {n.count ? (
            <span className="count" aria-label={`${n.count} new`}>
              {n.count}
            </span>
          ) : null}
        </Link>
      ))}
      {isAdmin &&
        ADMIN_NAV.map((n) => (
          <Link key={n.href} href={n.href} aria-current={isActive(pathname, n.href) ? "page" : undefined}>
            <Icon name={n.icon} />
            {n.label}
          </Link>
        ))}
    </nav>
  );
}

export function MeLink({ children, href = "/me" }: { children: React.ReactNode; href?: string }) {
  const pathname = usePathname();
  return (
    <Link href={href} className="side-me" aria-current={isActive(pathname, href) ? "page" : undefined}>
      {children}
    </Link>
  );
}

const MORE: { href: string; label: string; icon: IconName }[] = [
  { href: "/wall", label: "The Celebration Wall", icon: "wall" },
  { href: "/book-club", label: "Book Club", icon: "book" },
  { href: "/meet", label: "Meet the Twenty", icon: "meet" },
  { href: "/me", label: "Get to Know Me", icon: "me" },
];

export function BottomBar({ isAdmin, extra, client = false }: { isAdmin: boolean; extra?: NavItem[]; client?: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const more: { href: string; label: string; icon: IconName; count?: number }[] = [
    ...(isAdmin ? [] : [{ href: YEAR_HREF, label: "My Year", icon: "year" as const }]),
    ...MORE,
    ...(extra ?? []),
    ...(isAdmin ? ADMIN_NAV : []),
  ];
  const moreActive = more.some((m) => isActive(pathname, m.href));
  const moreCount = (extra ?? []).reduce((n, e) => n + (e.count ?? 0), 0);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    sheetRef.current?.querySelector("a")?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const items: { href: string; label: string; icon: IconName }[] = [
    { href: "/", label: "Welcome", icon: "home" },
    { href: "/library", label: "Library", icon: "library" },
    { href: "/blueprint", label: "Blueprint", icon: "blueprint" },
    { href: "/table", label: "Table", icon: "table" },
  ];
  if (client) {
    const items = [CLIENT_NAV[0], ...(extra ?? []).slice(0, 3), CLIENT_NAV[1]];
    const short = (label: string) => (label === "My line to Leah" ? "Leah" : label.replace(/^My /, ""));
    return (
      <nav className="bottom-bar" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }} aria-label="Rooms">
        {items.map((i) => (
          <Link key={i.href} href={i.href} aria-current={isActive(pathname, i.href) ? "page" : undefined}>
            <Icon name={i.icon} />
            <span className="bottom-label">{short(i.label)}</span>
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <>
      {open && (
        <>
          <div className="sheet-backdrop" onClick={() => setOpen(false)} aria-hidden="true" />
          <div className="more-sheet" id="more-sheet" ref={sheetRef}>
            <nav aria-label="More rooms">
              {more.map((m) => (
                <Link key={m.href} href={m.href} aria-current={isActive(pathname, m.href) ? "page" : undefined}>
                  <Icon name={m.icon} />
                  {m.label}
                  {m.count ? (
                    <span className="tag tag--gold" style={{ marginLeft: "auto" }}>
                      {m.count} new
                    </span>
                  ) : null}
                </Link>
              ))}
            </nav>
          </div>
        </>
      )}
      <nav className="bottom-bar" aria-label="Rooms">
        {items.map((i) => (
          <Link key={i.href} href={i.href} aria-current={isActive(pathname, i.href) ? "page" : undefined}>
            <Icon name={i.icon} />
            {i.label}
          </Link>
        ))}
        <button type="button" aria-expanded={open} aria-controls="more-sheet" data-active={moreActive && !open} onClick={() => setOpen((o) => !o)}>
          <Icon name={open ? "close" : "more"} />
          More
          {moreCount > 0 && !open && <span className="dot" style={{ position: "absolute", top: 10, right: "calc(50% - 16px)" }} aria-hidden="true" />}
        </button>
      </nav>
    </>
  );
}
