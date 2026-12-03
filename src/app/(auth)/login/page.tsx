import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentMember } from "@/lib/auth";
import { AuthFrame } from "../AuthFrame";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getCurrentMember()) redirect("/");
  return (
    <AuthFrame>
      <LoginForm />
    </AuthFrame>
  );
}
