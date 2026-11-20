import { useMemo, useState } from "react";
import { ArrowUpRight, Play, Search, Video } from "lucide-react";
import { Input } from "@/components/ui/input";

const visitMiPlaylistUrl = "https://www.youtube.com/playlist?list=PLEEab4qvsjMk";

interface ChannelVideo {
  id: string;
  title: string;
  publishedAt: string;
  duration?: string;
}

const channelVideos: ChannelVideo[] = [
  { id: "VE9eH5QZPwo", title: "Visit MI - Overview | User Guide", publishedAt: "2026-11-12T10:52:05Z", duration: "0:34" },
  { id: "jTDgSWR39-E", title: "Visit MI - Sign Up | User Guide", publishedAt: "2026-11-16T20:28:45Z", duration: "0:31" },
  { id: "tp8CkzR0h9w", title: "Visit MI - Visitors Module | User Guide", publishedAt: "2026-11-12T11:08:24Z", duration: "0:52" },
  { id: "r77NDz__oAU", title: "Visit MI - Check-In Module | User Guide", publishedAt: "2026-11-12T11:11:51Z", duration: "0:55" },
  { id: "Q5nq0SFd51U", title: "Visit MI - Team Module | User Guide", publishedAt: "2026-11-12T11:15:35Z", duration: "0:34" },
  { id: "H0O9X2isdbU", title: "Visit MI - Vehicle Module | User Guide", publishedAt: "2026-11-12T11:21:35Z", duration: "0:26" },
  { id: "sTbokDGPeZU", title: "Visit MI - Analytics Module | User Guide", publishedAt: "2026-11-12T11:24:03Z", duration: "0:23" },
  { id: "RP4-MZKcrwM", title: "Visit MI - Audit Module | User Guide", publishedAt: "2026-11-16T09:42:37Z", duration: "1:05" },
  { id: "2ia9NBAjeaM", title: "Visit MI - Settings | User Guide", publishedAt: "2026-11-16T11:43:31Z", duration: "1:51" },
];

const formatPublishedDate = (value: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));

export default function YouTubeVideosPage() {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return channelVideos;
    return channelVideos.filter((video) => video.title.toLowerCase().includes(q));
  }, [searchQuery]);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-maroon/10 bg-maroon/5 px-3 py-1 text-xs font-semibold text-maroon">
          <Video className="size-3.5" aria-hidden="true" />
          Help &amp; support
        </div>
        <h1 className="font-heading text-2xl font-semibold text-slate-900 sm:text-3xl">YouTube Videos</h1>
        <p className="max-w-2xl text-sm leading-6 text-slate-600">
          Watch Visit MI walkthroughs and product guides from Racca Infotech.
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
                <h2 id="video-library-title" className="text-base font-semibold text-slate-900">Visit MI video guides</h2>
                <p className="mt-1 text-sm text-slate-600">All walkthrough and module guides for Visit MI, from the Racca Infotech channel.</p>
              </div>
            </div>
            <a
              href={visitMiPlaylistUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon/30 sm:self-auto"
            >
              <Play className="size-4 fill-current text-red-600" aria-hidden="true" />
              View Visit MI playlist
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="p-5 sm:p-7">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative max-w-sm flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <Input
                type="text"
                placeholder="Search video guides by topic or module..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 text-sm"
              />
            </div>
            <p className="text-xs font-medium text-slate-500">
              Showing {filteredVideos.length} of {channelVideos.length} videos
            </p>
          </div>

          {filteredVideos.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center">
              <Video className="mx-auto size-8 text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-slate-900">No videos found</p>
              <p className="mt-1 text-xs text-slate-500">No video guide matched &ldquo;{searchQuery}&rdquo;. Try another search term.</p>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {filteredVideos.map((video) => (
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
                      alt={video.title}
                      loading="lazy"
                      className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-slate-950/10 transition-colors group-hover:bg-slate-950/25">
                      <span className="flex size-12 items-center justify-center rounded-full bg-red-600 text-white shadow-lg transition-transform group-hover:scale-110">
                        <Play className="ml-0.5 size-5 fill-current" aria-hidden="true" />
                      </span>
                    </span>
                    {video.duration && (
                      <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-sm">
                        {video.duration}
                      </span>
                    )}
                  </div>
                  <div className="space-y-2 p-4">
                    <h3 className="line-clamp-2 min-h-10 text-sm font-semibold leading-5 text-slate-900 group-hover:text-maroon">{video.title}</h3>
                    <p className="text-xs text-slate-500">{formatPublishedDate(video.publishedAt)}</p>
                  </div>
                </a>
              ))}
            </div>
          )}

          <p className="mt-6 text-xs leading-5 text-slate-500">Showing all Visit MI videos from your dedicated playlist. Select a video to watch it on YouTube, or open the playlist to browse all videos.</p>
        </div>
      </section>
    </div>
  );
}
