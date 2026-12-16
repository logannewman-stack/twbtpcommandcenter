// Course videos are best kept on a video service and shown here: YouTube, Vimeo, Loom or Wistia.
// This turns the link Leah pastes (any of the usual shapes) into the address the player needs.

export type VideoEmbed = { provider: "YouTube" | "Vimeo" | "Loom" | "Wistia"; src: string };

export function videoEmbed(raw: string | null | undefined): VideoEmbed | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^www\./, "").replace(/^m\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  const id = (s: string | undefined, re = /^[A-Za-z0-9_-]{6,64}$/) => (s && re.test(s) ? s : null);

  if (host === "youtu.be" || host === "youtube.com" || host === "youtube-nocookie.com") {
    let v: string | null = null;
    if (host === "youtu.be") v = id(parts[0]);
    else if (parts[0] === "watch") v = id(url.searchParams.get("v") ?? undefined);
    else if (["embed", "shorts", "live", "v"].includes(parts[0])) v = id(parts[1]);
    if (!v) return null;
    const start = Number(url.searchParams.get("t")?.replace(/s$/, "") ?? url.searchParams.get("start") ?? 0);
    const q = new URLSearchParams({ rel: "0", modestbranding: "1" });
    if (Number.isInteger(start) && start > 0) q.set("start", String(start));
    return { provider: "YouTube", src: `https://www.youtube-nocookie.com/embed/${v}?${q}` };
  }

  if (host === "vimeo.com" || host === "player.vimeo.com") {
    // vimeo.com/123, vimeo.com/123/abcdef (private link), player.vimeo.com/video/123?h=abcdef,
    // vimeo.com/channels/staffpicks/123, vimeo.com/showcase/1/video/123
    const nums = parts.map((p, i) => ({ p, i })).filter(({ p }) => /^\d{5,12}$/.test(p));
    const hit = nums[nums.length - 1];
    if (!hit) return null;
    const hash = url.searchParams.get("h") ?? (parts[hit.i + 1] && /^[0-9a-f]{6,20}$/i.test(parts[hit.i + 1]) ? parts[hit.i + 1] : null);
    const q = new URLSearchParams({ dnt: "1" });
    if (hash) q.set("h", hash);
    return { provider: "Vimeo", src: `https://player.vimeo.com/video/${hit.p}?${q}` };
  }

  if (host === "loom.com") {
    const v = ["share", "embed"].includes(parts[0]) ? id(parts[1], /^[0-9a-f]{16,64}$/i) : null;
    if (!v) return null;
    return { provider: "Loom", src: `https://www.loom.com/embed/${v}` };
  }

  if (host.endsWith("wistia.com") || host.endsWith("wistia.net") || host === "wi.st") {
    const i = parts.findIndex((p) => p === "medias" || p === "iframe");
    const v = id(i >= 0 ? parts[i + 1] : undefined, /^[a-z0-9]{6,20}$/i);
    if (!v) return null;
    return { provider: "Wistia", src: `https://fast.wistia.net/embed/iframe/${v}` };
  }

  return null;
}

/** For the course builder: a plain word on what's wrong with a link, or null when it's fine. */
export function videoLinkProblem(raw: string): string | null {
  if (!raw.trim()) return null;
  if (videoEmbed(raw)) return null;
  return "That link isn't one we can play here. Paste the share link from YouTube, Vimeo, Loom or Wistia.";
}
