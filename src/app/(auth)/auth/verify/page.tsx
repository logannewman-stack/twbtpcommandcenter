import type { Metadata } from "next";
import { VerifyForm } from "./VerifyForm";

export const metadata: Metadata = { title: "Signing you in" };

// The link in her email lands here. The token is only used when this page submits it, so
// email security scanners that open links ahead of her don't use it up.
export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <main className="center-page">
      <div className="center-card card stack-sm" style={{ textAlign: "center" }}>
        <p className="label">The Owners&apos; Lounge</p>
        <VerifyForm token={token ?? ""} />
      </div>
    </main>
  );
}
