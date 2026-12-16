"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { attachUpload, startUpload } from "@/app/actions/courses";
import { Icon } from "@/components/Icons";
import { toast } from "@/components/Toaster";

type Item = { name: string; pct: number; error?: string; done?: boolean };

function sendFile(url: string, headers: Record<string, string>, file: File, onPct: (n: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onPct(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let msg = "";
      try {
        const j = JSON.parse(xhr.responseText) as { error?: string; message?: string; statusCode?: string };
        msg = `${j.message ?? ""} ${j.error ?? ""} ${j.statusCode ?? ""}`;
      } catch {
        msg = xhr.responseText;
      }
      if (xhr.status === 413 || /maximum allowed size|too large|413/i.test(msg)) {
        return reject(
          new Error(
            "That file is bigger than your file storage allows (50 MB on Supabase's free plan). For videos, a YouTube, Vimeo or Loom link works for any length.",
          ),
        );
      }
      reject(new Error(xhr.status === 403 ? "The upload took too long to start. Please try again." : "The upload didn't go through. Please try again."));
    };
    xhr.onerror = () => reject(new Error("The connection dropped during the upload. Please try again."));
    xhr.send(file);
  });
}

/**
 * Sends files straight to storage with a progress bar, then puts them on the lesson. Large files
 * never pass through the Lounge's own server, so a long video or a big workbook is fine.
 */
export function FileUpload({
  courseId,
  lessonId,
  kind,
  label,
  accept,
}: {
  courseId: string;
  lessonId: string;
  kind: "video" | "file";
  label: string;
  accept?: string;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [items, setItems] = useState<Item[]>([]);
  const busy = items.some((i) => !i.done && !i.error);

  async function upload(files: File[]) {
    const start = items.filter((i) => !i.done && !i.error);
    const list: Item[] = [...start, ...files.map((f) => ({ name: f.name, pct: 0 }))];
    setItems(list);
    const set = (name: string, patch: Partial<Item>) => setItems((cur) => cur.map((i) => (i.name === name ? { ...i, ...patch } : i)));
    let added = 0;
    for (const file of files) {
      try {
        const ready = await startUpload({ courseId, kind, name: file.name, size: file.size });
        if (!ready.ok) throw new Error(ready.error);
        await sendFile(ready.target.url, ready.target.headers, file, (pct) => set(file.name, { pct }));
        const saved = await attachUpload({ lessonId, kind, path: ready.path, name: file.name.replace(/\.[^.]+$/, ""), size: file.size });
        if (saved.error) throw new Error(saved.error);
        set(file.name, { pct: 100, done: true });
        added++;
      } catch (e) {
        set(file.name, { error: (e as Error).message });
      }
    }
    if (added) {
      toast(kind === "video" ? "Video added." : added === 1 ? "File added." : `${added} files added.`);
      router.refresh();
      setItems((cur) => cur.filter((i) => !i.done));
    }
    if (input.current) input.current.value = "";
  }

  return (
    <div className="upload">
      <label htmlFor={id} className={`btn btn--small${busy ? " is-busy" : ""}`} aria-disabled={busy}>
        <Icon name="upload" />
        {busy ? "Uploading…" : label}
      </label>
      <input
        ref={input}
        id={id}
        type="file"
        className="sr-only"
        accept={accept}
        multiple={kind === "file"}
        disabled={busy}
        onChange={(e) => {
          const files = Array.from(e.currentTarget.files ?? []);
          if (files.length) void upload(files);
        }}
      />
      {items.length > 0 && (
        <ul className="upload-list" aria-live="polite">
          {items.map((i) => (
            <li key={i.name} className={i.error ? "is-error" : ""}>
              <span className="upload-name">{i.name}</span>
              {i.error ? (
                <span className="small" role="alert">
                  {i.error}{" "}
                  <button type="button" className="link-button" onClick={() => setItems((cur) => cur.filter((x) => x !== i))}>
                    Dismiss
                  </button>
                </span>
              ) : (
                <span className="upload-bar" role="progressbar" aria-label={`Uploading ${i.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={i.pct}>
                  <i style={{ width: `${i.pct}%` }} />
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
