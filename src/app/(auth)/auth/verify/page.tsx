import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { env } from "@/lib/env";
import { AuthCenter } from "../../AuthFrame";
import { VerifyForm } from "./VerifyForm";

export const metadata: Metadata = { title: "Signing you in" };

// The link in her email lands here. The token is only used when this page submits it, so
// email security scanners that open links ahead of her don't use it up.
export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  if (env.demo) redirect("/"); // the preview has no sign in
  const { token } = await searchParams;
  return (
    <AuthCenter>
      <VerifyForm token={token ?? ""} />
    </AuthCenter>
  );
}
