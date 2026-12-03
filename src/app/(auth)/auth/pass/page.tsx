import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/auth";
import { env } from "@/lib/env";
import { AuthFrame } from "../../AuthFrame";
import { PassForm } from "./PassForm";

export const metadata: Metadata = { title: "Preview access" };

// Only exists while PREVIEW_PASS is set in Vercel. Nothing links here.
export default async function PassPage() {
  if (!env.previewPass || env.demo) notFound();
  if (await getCurrentMember()) redirect("/");
  return (
    <AuthFrame>
      <PassForm />
    </AuthFrame>
  );
}
