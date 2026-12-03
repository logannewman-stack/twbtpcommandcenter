import Link from "next/link";
import { CompassRose } from "@/components/Icons";

export default function NotFound() {
  return (
    <main className="center-page">
      <div className="center-card card card--navy" style={{ textAlign: "center", padding: "44px 30px" }}>
        <CompassRose />
        <p className="label">The Owners&rsquo; Lounge</p>
        <h1 className="display" style={{ color: "var(--ivory)" }}>
          This room isn&apos;t <em>here.</em>
        </h1>
        <p style={{ margin: "14px auto 22px", maxWidth: "34ch", color: "rgba(251,248,242,.8)" }}>The link may be old, or the page has moved. Everything else is right where you left it.</p>
        <Link className="btn btn--primary" href="/">
          Back to Welcome
        </Link>
      </div>
    </main>
  );
}
