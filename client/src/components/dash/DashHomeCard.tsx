import { Link } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";

interface MenuCardItem {
  key: string;
  label: string;
  icon: LucideIcon;
  bg: string;
  path: string;
  badge?: number;
}

interface MenuCardProps {
  item: MenuCardItem;
  animationDelay: number;
}

function MenuCard({ item, animationDelay }: MenuCardProps) {
  const Icon = item.icon;
  return (
    <div className="animate-dashboard-rise" style={{ animationDelay: `${animationDelay}ms` }}>
      <Card className="group border-white/20 bg-white/10 text-white shadow-lg shadow-black/10 transition-all duration-200 hover:-translate-y-1 hover:scale-[1.03] hover:bg-white/20 hover:shadow-xl">
        <Link to={item.path}>
          <CardContent className="relative flex flex-col items-center justify-center gap-3 p-3 lg:p-4">
            {item.badge != null && item.badge > 0 && (
              <span className="absolute top-2 right-2 min-w-5 h-5 px-1 rounded-full bg-rose-600 text-white text-[10px] font-semibold flex items-center justify-center">
                {item.badge > 9 ? "9+" : item.badge}
              </span>
            )}
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center ${item.bg} shadow-md transition-transform duration-200 group-hover:scale-110`}
            >
              <Icon size={35} color="white" strokeWidth={1.5} />
            </div>

            <span className="text-md text-center font-semibold text-white">
              {item.label}
            </span>
          </CardContent>
        </Link>
      </Card>
    </div>
  );
}

interface DashHomeCardProp {
  tasks: readonly MenuCardItem[];
}

export default function DashHomeCard({ tasks = [] }: DashHomeCardProp) {
  const [search, setSearch] = useState("");
  const filteredTasks = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return tasks;
    return tasks.filter((item) =>
      `${item.label} ${item.key}`.toLocaleLowerCase().includes(query),
    );
  }, [search, tasks]);

  return (
    <main className="flex-1 flex flex-col items-center justify-center gap-6 lg:px-6 pb-6">
      <div className="animate-dashboard-rise relative w-full max-w-md">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-white/70"
        />
        <input
          type="search"
          aria-label="Search dashboard cards"
          placeholder="Search dashboard..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="h-11 w-full rounded-2xl border border-white/25 bg-white/10 py-3 pl-12 pr-11 text-white shadow-lg shadow-black/10 backdrop-blur-md outline-none transition placeholder:text-white/60 focus:border-white/50 focus:bg-white/15 focus:ring-2 focus:ring-white/20"
        />
        {search && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setSearch("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-white/70 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>

      {filteredTasks.length > 0 ? (
        <div className="grid w-full max-w-170 grid-cols-2 gap-3 md:grid-cols-3">
          {filteredTasks.map((item, index) => (
            <MenuCard key={item.key} item={item} animationDelay={70 + index * 45} />
          ))}
        </div>
      ) : (
        <p role="status" className="text-center text-sm text-white/75">
          No dashboard cards match “{search.trim()}”.
        </p>
      )}
    </main>
  );
}
