import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { signedUrl } from "@/lib/storage";
import { fullName, initials } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { BottomBar, MeLink, SideNav } from "@/components/Nav";
import { signOut } from "@/app/actions/auth";

export default async function LoungeLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMember();
  const photo = me.photo_path ? await signedUrl(me.photo_path) : null;
  const isAdmin = me.role === "admin";
  const displayName = [me.honorific, fullName(me)].filter(Boolean).join(" ");

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Skip to the page
      </a>
      <aside className="side">
        <Link href="/" className="brand">
          <div className="eyebrow">Leah Roling Coaching</div>
          <div className="name">The Owners&apos; Lounge</div>
          <div className="sub">The Woman Behind the Practice · 2027</div>
        </Link>
        <SideNav isAdmin={isAdmin} />
        <MeLink>
          <Avatar initials={initials(me)} photoUrl={photo} tone="gold" />
          <span>
            <span className="who" style={{ display: "block" }}>
              {displayName}
            </span>
            <span className="what">My get to know me answers</span>
          </span>
        </MeLink>
      </aside>

      <div>
        <header className="mobile-top">
          <Link href="/" className="brand-mini">
            The Owners&apos; Lounge
          </Link>
          <Link href="/me" aria-label="Get to Know Me and settings">
            <Avatar initials={initials(me)} photoUrl={photo} size="sm" tone="gold" />
          </Link>
        </header>
        <main id="main" className="main">
          {me.status === "alumna" && (
            <p className="notice" style={{ marginBottom: 18 }}>
              Your year has wrapped. Everything here is yours to look through and download.
            </p>
          )}
          {children}
          <footer className="footer">
            <span>Leah Roling Coaching · The Woman Behind the Practice · 2027</span>
            <Link href="/privacy">Privacy</Link>
            <form action={signOut}>
              <button type="submit">Sign out</button>
            </form>
          </footer>
        </main>
      </div>
      <BottomBar isAdmin={isAdmin} />
    </div>
  );
}
