import { Input } from "@/components/ui/input";
import { Search, X } from "lucide-react";

interface FeedbackFiltersProps {
  searchInput: string;
  setSearchInput: React.Dispatch<React.SetStateAction<string>>;
  handleClear: () => void;
  totalSubmissions?: number;
}

export default function FeedbackFilters({
  searchInput,
  setSearchInput,
  handleClear,
  totalSubmissions,
}: FeedbackFiltersProps) {
  return (
    <section className="mt-6 px-4 lg:px-10">
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        {/* Search Bar */}
        <div className="relative w-full sm:max-w-md">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            size={16}
          />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by subject, message, organization or user..."
            className="pl-9 pr-9 bg-white border border-input shadow-xs"
          />
          {searchInput && (
            <button
              type="button"
              onClick={handleClear}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Total Count */}
        {totalSubmissions !== undefined && (
          <div className="text-xs text-slate-500 font-medium">
            Total: {totalSubmissions} {totalSubmissions === 1 ? "submission" : "submissions"}
          </div>
        )}
      </div>
    </section>
  );
}
