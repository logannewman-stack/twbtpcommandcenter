// Sends one file from the browser straight to storage, with progress. Shared by course uploads and My Room.

export function sendFile(url: string, headers: Record<string, string>, file: File, onPct: (n: number) => void): Promise<void> {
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
