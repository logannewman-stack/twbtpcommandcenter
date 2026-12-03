import { mainFeedResponse } from "@/lib/data/feeds";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return mainFeedResponse(new URL(req.url).searchParams.get("token"));
}
