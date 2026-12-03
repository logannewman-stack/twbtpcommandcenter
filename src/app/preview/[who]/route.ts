import { notFound } from "next/navigation";
import { BASE_PATH, env } from "@/lib/env";
import { PREVIEW_COOKIE, personaFor } from "@/lib/preview";

// The preview bar's "See it as" links: /lounge/preview/priya?to=/table opens the Table as Priya.
// Only exists in preview mode, where there is nothing private to see.
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: { params: Promise<{ who: string }> }) {
  if (!env.demo) notFound();
  const { who } = await ctx.params;
  const persona = personaFor(who);
  const to = new URL(request.url).searchParams.get("to") ?? "/";
  // Only a page inside the Lounge, never another site.
  const page = /^\/(?![/\\])[\w\-/?=&.%]*$/.test(to) ? to : "/";
  const res = new Response(null, {
    status: 303,
    headers: { Location: `${BASE_PATH}${page === "/" ? "" : page}`, "Cache-Control": "no-store" },
  });
  const cookie = [
    `${PREVIEW_COOKIE}=${persona.key}`,
    `Path=${BASE_PATH}`,
    "Max-Age=2592000",
    "SameSite=Lax",
    "HttpOnly",
    ...(env.isProduction ? ["Secure"] : []),
  ].join("; ");
  res.headers.append("Set-Cookie", cookie);
  return res;
}
