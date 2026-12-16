import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { env } from "@/lib/env";
import { AuthFrame } from "../../AuthFrame";
import { ForgotForm } from "./ForgotForm";

export const metadata: Metadata = { title: "Choose a password" };

export default function ForgotPage() {
  if (env.demo) redirect("/"); // the preview has no sign in
  return (
    <AuthFrame>
      <ForgotForm />
    </AuthFrame>
  );
}
