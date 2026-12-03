"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icons";

export const NAV = [
  { href: "/", label: "Welcome" },
  { href: "/library", label: "The Library" },
  { href: "/blueprint", label: "My Blueprint" },
  { href: "/table", label: "The Table" },
  { href: "/wall", label: "The Celebration Wall" },
  { href: "/book-club", label: "Book Club" },
  { href: "/meet", label: "Meet the Twenty" },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SideNav({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Rooms" className="side-nav">
      {NAV.map((n) => (
        <Link key={n.href} href={n.href} aria-current={isActive(pathname, n.href) ? "page" : undefined}>
          {n.label}
        </Link>
      ))}
      {isAdmin && (
        <>
          <div className="side-divider" role="separator" />
          <Link href="/desk" aria-current={isActive(pathname, "/desk") ? "page" : undefined}>
            Leah&apos;s Desk
          </Link>
        </>
      )}
    </nav>
  );
}

export function MeLink({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <Link href="/me" className="side-me" aria-current={isActive(pathname, "/me") ? "page" : undefined}>
      {children}
    </Link>
  );
}

const MORE = [
  { href: "/wall", label: "The Celebration Wall" },
  { href: "/book-club", label: "Book Club" },
  { href: "/meet", label: "Meet the Twenty" },
  { href: "/me", label: "Get to Know Me" },
];

export function BottomBar({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const more = isAdmin ? [...MORE, { href: "/desk", label: "Leah's Desk" }] : MORE;
  const moreActive = more.some((m) => isActive(pathname, m.href));

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    sheetRef.current?.querySelector("a")?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const items = [
    { href: "/", label: "Welcome", icon: "home" as const },
    { href: "/library", label: "Library", icon: "library" as const },
    { href: "/blueprint", label: "Blueprint", icon: "blueprint" as const },
    { href: "/table", label: "Table", icon: "table" as const },
  ];
  return (
    <>
      {open && (
        <div className="more-sheet" id="more-sheet" ref={sheetRef}>
          <nav aria-label="More rooms">
            {more.map((m) => (
              <Link key={m.href} href={m.href} aria-current={isActive(pathname, m.href) ? "page" : undefined}>
                {m.label}
              </Link>
            ))}
          </nav>
        </div>
      )}
      <nav className="bottom-bar" aria-label="Rooms">
        {items.map((i) => (
          <Link key={i.href} href={i.href} aria-current={isActive(pathname, i.href) ? "page" : undefined}>
            <Icon name={i.icon} />
            {i.label}
          </Link>
        ))}
        <button
          type="button"
          aria-expanded={open}
          aria-controls="more-sheet"
          onClick={() => setOpen((o) => !o)}
          style={moreActive && !open ? { opacity: 1, color: "var(--gold-light)" } : undefined}
        >
          <Icon name={open ? "close" : "more"} />
          More
        </button>
      </nav>
    </>
  );
}
