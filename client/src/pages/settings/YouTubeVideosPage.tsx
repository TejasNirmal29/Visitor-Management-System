import { ArrowUpRight, Play, Video } from "lucide-react";

const visitMiPlaylistUrl = "https://www.youtube.com/playlist?list=PLEEab4qvsjMk";
const channelVideos = [
  { id: "--OEpM5onVQ", title: "VisitMI - Software Overview | User Guide", publishedAt: "2026-11-04T11:28:12Z" },
  { id: "eTjwfZxiJho", title: "Visit MI – Visitor Module | User Guide | Racca Infotech", publishedAt: "2026-11-04T10:57:44Z" },
  { id: "ZUpBRApj3Bw", title: "Visit MI – Team Module | User Guide | Racca Infotech", publishedAt: "2026-11-04T10:55:29Z" },
  { id: "p4keXZSh2qo", title: "Visit MI – Check-In Module | User Guide | Racca Infotech", publishedAt: "2026-11-04T10:51:13Z" },
  { id: "eL_SYEnTQmY", title: "Visit MI – Vehicle Module | User Guide | Racca Infotech", publishedAt: "2026-11-04T10:46:15Z" },
  { id: "uJHeTNwY8gE", title: "Visit MI – Audit Module | User Guide | Racca Infotech", publishedAt: "2026-11-04T10:40:07Z" },
];

const formatPublishedDate = (value: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));

export default function YouTubeVideosPage() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-maroon/10 bg-maroon/5 px-3 py-1 text-xs font-semibold text-maroon">
          <Video className="size-3.5" aria-hidden="true" />
          Help &amp; support
        </div>
        <h1 className="font-heading text-2xl font-semibold text-slate-900 sm:text-3xl">YouTube Videos</h1>
        <p className="max-w-2xl text-sm leading-6 text-slate-600">
          Watch VisitMI walkthroughs and product guides from Racca Infotech.
        </p>
      </header>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-labelledby="video-library-title">
        <div className="border-b border-slate-100 bg-gradient-to-r from-maroon/[0.06] via-white to-white px-5 py-5 sm:px-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-maroon text-white shadow-sm">
                <Play className="size-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="video-library-title" className="text-base font-semibold text-slate-900">VisitMI video guides</h2>
                <p className="mt-1 text-sm text-slate-600">Selected videos about VisitMI, from the Racca Infotech channel.</p>
              </div>
            </div>
            <a
              href={visitMiPlaylistUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon/30 sm:self-auto"
            >
              <Play className="size-4 fill-current text-red-600" aria-hidden="true" />
              View VisitMI playlist
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="p-5 sm:p-7">
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {channelVideos.map((video) => (
              <a
                key={video.id}
                href={`https://www.youtube.com/watch?v=${video.id}`}
                target="_blank"
                rel="noreferrer"
                aria-label={`Watch ${video.title} on YouTube`}
                className="group overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon/40"
              >
                <div className="relative aspect-video overflow-hidden bg-slate-100">
                  <img
                    src={`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-slate-950/10 transition-colors group-hover:bg-slate-950/25">
                    <span className="flex size-12 items-center justify-center rounded-full bg-red-600 text-white shadow-lg transition-transform group-hover:scale-110">
                      <Play className="ml-0.5 size-5 fill-current" aria-hidden="true" />
                    </span>
                  </span>
                </div>
                <div className="space-y-2 p-4">
                  <h3 className="line-clamp-2 min-h-10 text-sm font-semibold leading-5 text-slate-900 group-hover:text-maroon">{video.title}</h3>
                  <p className="text-xs text-slate-500">{formatPublishedDate(video.publishedAt)}</p>
                </div>
              </a>
            ))}
          </div>
          <p className="mt-4 text-xs leading-5 text-slate-500">Showing VisitMI videos from your dedicated playlist. Select a video to watch it on YouTube, or open the playlist to browse all videos.</p>
        </div>
      </section>
    </div>
  );
}
