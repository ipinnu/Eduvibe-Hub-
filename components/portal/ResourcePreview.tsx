type ParsedResource =
  | { kind: "youtube"; embedUrl: string; label: string }
  | { kind: "loom"; embedUrl: string; label: string }
  | { kind: "video"; src: string; label: string }
  | { kind: "drive"; previewUrl: string; label: string }
  | { kind: "pdf"; src: string; label: string }
  | { kind: "link"; label: string };

function parseResourceUrl(rawUrl: string): ParsedResource {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname;

    if (host === "youtu.be") {
      const id = path.split("/").filter(Boolean)[0];
      if (id && /^[\w-]{6,20}$/.test(id)) {
        return { kind: "youtube", embedUrl: `https://www.youtube-nocookie.com/embed/${id}`, label: "Lesson video" };
      }
    }

    if (host.endsWith("youtube.com")) {
      const v = parsed.searchParams.get("v");
      if (v && /^[\w-]{6,20}$/.test(v)) {
        return { kind: "youtube", embedUrl: `https://www.youtube-nocookie.com/embed/${v}`, label: "Lesson video" };
      }
      const segments = path.split("/").filter(Boolean);
      if ((segments[0] === "shorts" || segments[0] === "embed") && segments[1] && /^[\w-]{6,20}$/.test(segments[1])) {
        return { kind: "youtube", embedUrl: `https://www.youtube-nocookie.com/embed/${segments[1]}`, label: "Lesson video" };
      }
    }

    if (host.endsWith("loom.com")) {
      const segments = path.split("/").filter(Boolean);
      if ((segments[0] === "share" || segments[0] === "embed") && segments[1] && /^[\w-]{10,64}$/.test(segments[1])) {
        return { kind: "loom", embedUrl: `https://www.loom.com/embed/${segments[1]}`, label: "Recorded explanation" };
      }
    }

    if (host === "drive.google.com") {
      const match = path.match(/\/file\/d\/([\w-]+)/);
      if (match?.[1]) {
        return {
          kind: "drive",
          previewUrl: `https://drive.google.com/file/d/${match[1]}/preview`,
          label: "Worksheet / class file",
        };
      }
      return { kind: "link", label: "Google Drive material" };
    }

    if (/\.(mp4|webm|mov)(\?.*)?$/i.test(rawUrl)) {
      return { kind: "video", src: rawUrl, label: "Lesson video" };
    }

    if (/\.pdf(\?.*)?$/i.test(rawUrl)) {
      return { kind: "pdf", src: rawUrl, label: "PDF worksheet" };
    }
  } catch {
    // Fall back to external link button.
  }

  return { kind: "link", label: "Worksheet / learning material" };
}

export function ResourcePreview({ url, title }: { url: string; title: string }) {
  const resource = parseResourceUrl(url);

  return (
    <div className="mt-3 rounded-xl border border-ev-line bg-ev-board/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[9px] font-bold uppercase tracking-wide text-ev-green-mid">
          {resource.label}
        </span>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-9 items-center rounded-lg border border-ev-line bg-white px-3 py-1.5 text-[10px] font-extrabold text-ev-green transition hover:bg-ev-yellow-lt"
        >
          Open in new tab ↗
        </a>
      </div>

      {resource.kind === "youtube" || resource.kind === "loom" ? (
        <div className="mt-3 aspect-video overflow-hidden rounded-xl border border-ev-line bg-ev-ink">
          <iframe
            src={resource.embedUrl}
            title={title}
            className="h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      ) : null}

      {resource.kind === "video" ? (
        <video
          controls
          preload="metadata"
          src={resource.src}
          className="mt-3 aspect-video w-full rounded-xl border border-ev-line bg-ev-ink"
        />
      ) : null}

      {resource.kind === "drive" || resource.kind === "pdf" ? (
        <details className="mt-2">
          <summary className="cursor-pointer py-1 text-[10px] font-extrabold text-ev-green">
            Preview worksheet inside portal
          </summary>
          <div className="mt-2 h-80 overflow-hidden rounded-xl border border-ev-line bg-white">
            <iframe
              src={resource.kind === "drive" ? resource.previewUrl : resource.src}
              title={title}
              className="h-full w-full"
            />
          </div>
        </details>
      ) : null}
    </div>
  );
}
