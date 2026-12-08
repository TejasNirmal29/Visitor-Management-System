import { Link, useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Search, X, ArrowRight, CornerDownLeft, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { useSelector } from "react-redux";
import { selectUser } from "@/lib/features/auth/authSlice";
import {
  getNavigationSearchIndex,
  searchNavigationItems,
  type NavigationSearchItem,
} from "@/lib/navigationSearchIndex";

export interface MenuCardItem {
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
  const user = useSelector(selectUser);
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const resultsListRef = useRef<HTMLUListElement>(null);

  // Build role-aware navigation catalog
  const navigationCatalog = useMemo(() => {
    return getNavigationSearchIndex(user);
  }, [user]);

  // Deep search matching subcategories and screens
  const quickNavResults = useMemo(() => {
    if (!search.trim()) return [];
    return searchNavigationItems(navigationCatalog, search, 8);
  }, [navigationCatalog, search]);

  // Filter top-level cards as well
  const filteredTasks = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return tasks;
    return tasks.filter((item) =>
      `${item.label} ${item.key}`.toLocaleLowerCase().includes(query),
    );
  }, [search, tasks]);

  useEffect(() => {
    setSelectedIndex(0);
    setIsDropdownOpen(Boolean(search.trim()));
  }, [search]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Ensure active keyboard item is scrolled into view in dropdown
  useEffect(() => {
    if (isDropdownOpen && resultsListRef.current) {
      const activeEl = resultsListRef.current.children[selectedIndex] as HTMLElement;
      if (activeEl) {
        activeEl.scrollIntoView({ block: "nearest" });
      }
    }
  }, [selectedIndex, isDropdownOpen]);

  const handleSelectResult = (item: NavigationSearchItem) => {
    setIsDropdownOpen(false);
    setSearch("");
    navigate(item.path);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isDropdownOpen || quickNavResults.length === 0) {
      if (e.key === "Enter" && filteredTasks.length > 0) {
        navigate(filteredTasks[0].path);
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % quickNavResults.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + quickNavResults.length) % quickNavResults.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = quickNavResults[selectedIndex] || quickNavResults[0];
      if (target) {
        handleSelectResult(target);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setIsDropdownOpen(false);
    }
  };

  return (
    <main className="flex-1 flex flex-col items-center justify-start pt-3 sm:pt-6 gap-5 sm:gap-6 lg:px-6 pb-6 w-full max-w-5xl mx-auto">
      <div ref={searchContainerRef} className="animate-dashboard-rise relative w-full max-w-170 z-30">
        <div className="relative w-full">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-white/70"
          />
          <input
            type="search"
            aria-label="Search dashboard and subcategories"
            placeholder="Search screens, modules, or subcategories (e.g. departments, billing, rules)..."
            value={search}
            onFocus={() => {
              if (search.trim()) setIsDropdownOpen(true);
            }}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={handleKeyDown}
            className="h-12 w-full rounded-2xl border border-white/25 bg-white/10 py-3 pl-12 pr-11 text-sm text-white shadow-lg shadow-black/15 backdrop-blur-md outline-none transition placeholder:text-white/60 focus:border-white/50 focus:bg-white/15 focus:ring-2 focus:ring-white/25"
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setSearch("");
                setIsDropdownOpen(false);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-white/70 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          )}
        </div>

        {/* Quick Navigation Spotlight Dropdown */}
        {isDropdownOpen && search.trim() && (
          <div className="absolute top-full left-0 right-0 mt-2 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl shadow-black/25 animate-in fade-in-50 zoom-in-95 duration-150">
            {quickNavResults.length > 0 ? (
              <>
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/90 px-4 py-2.5 text-[11px] font-medium text-slate-500">
                  <span className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[10px] text-slate-600">
                    <Sparkles className="size-3 text-amber-500" />
                    Quick Navigation Matches
                  </span>
                  <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 font-mono">
                    {quickNavResults.length} screen{quickNavResults.length > 1 ? "s" : ""}
                  </span>
                </div>
                <ul
                  ref={resultsListRef}
                  role="listbox"
                  aria-label="Quick navigation suggestions"
                  className="max-h-[360px] overflow-y-auto p-1.5 divide-y divide-slate-100 [scrollbar-width:thin] [scrollbar-color:#cbd5e1_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-slate-300 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-slate-400"
                >
                  {quickNavResults.map((item, index) => {
                    const ItemIcon = item.icon;
                    const isSelected = index === selectedIndex;
                    return (
                      <li
                        key={item.id}
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => handleSelectResult(item)}
                        onMouseEnter={() => setSelectedIndex(index)}
                        className={`group flex items-center gap-3 rounded-xl p-2.5 cursor-pointer transition-all duration-150 ${
                          isSelected
                            ? "bg-slate-100/90 text-slate-900 border border-slate-200 shadow-2xs"
                            : "hover:bg-slate-50 text-slate-800 border border-transparent"
                        }`}
                      >
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all ${
                            isSelected
                              ? "bg-[#701a40] text-white shadow-sm font-bold"
                              : "bg-slate-100 text-slate-600 border border-slate-200/60 group-hover:bg-slate-200/70 group-hover:text-slate-800"
                          }`}
                        >
                          <ItemIcon className="size-5" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase transition-colors ${
                                isSelected
                                  ? "bg-[#701a40] text-white border-transparent"
                                  : "bg-[#701a40]/10 text-[#701a40] border border-[#701a40]/20"
                              }`}
                            >
                              {item.category}
                            </span>
                            <span className={`font-semibold text-sm truncate ${
                              isSelected ? "text-[#701a40]" : "text-slate-900"
                            }`}>
                              {item.title}
                            </span>
                          </div>
                          <p className={`mt-0.5 text-xs truncate transition-colors ${
                            isSelected ? "text-slate-600" : "text-slate-500"
                          }`}>
                            {item.description}
                          </p>
                        </div>

                        <div className="shrink-0 flex items-center pl-2">
                          {isSelected ? (
                            <span className="flex items-center gap-1 text-[11px] font-semibold text-[#701a40] bg-[#701a40]/10 border border-[#701a40]/20 px-2.5 py-1 rounded-lg shadow-2xs">
                              <CornerDownLeft className="size-3.5" />
                              Open
                            </span>
                          ) : (
                            <ArrowRight className="size-4 text-slate-400 group-hover:text-[#701a40] group-hover:translate-x-0.5 transition-all" />
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/90 px-4 py-2 text-[10px] text-slate-500">
                  <span className="flex items-center gap-1">
                    Press <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[9px] text-slate-700 shadow-2xs">↑</kbd> <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[9px] text-slate-700 shadow-2xs">↓</kbd> to navigate
                  </span>
                  <span className="flex items-center gap-1.5">
                    <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[9px] text-slate-700 shadow-2xs">Enter ↵</kbd> to open &bull; <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[9px] text-slate-700 shadow-2xs">ESC</kbd> to close
                  </span>
                </div>
              </>
            ) : (
              <div className="p-6 text-center text-sm text-slate-600">
                <p className="font-semibold text-slate-900">No matching screens or subcategories found for “{search.trim()}”.</p>
                <p className="mt-1 text-xs text-slate-500">Try searching for departments, billing, rules, branches, vehicles, assets, or audit.</p>
              </div>
            )}
          </div>
        )}
      </div>

      {filteredTasks.length > 0 ? (
        <div className="grid w-full max-w-170 grid-cols-2 gap-3 md:grid-cols-3">
          {filteredTasks.map((item, index) => (
            <MenuCard key={item.key} item={item} animationDelay={70 + index * 45} />
          ))}
        </div>
      ) : search.trim() && quickNavResults.length > 0 ? null : (
        <p role="status" className="text-center text-sm text-white/75">
          No dashboard cards match “{search.trim()}”.
        </p>
      )}
    </main>
  );
}
