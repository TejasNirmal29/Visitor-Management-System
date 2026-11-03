import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, X, Plus } from "lucide-react";
import { Link } from "react-router-dom";

interface PlanFiltersProps {
  searchInput: string;
  setSearchInput: React.Dispatch<React.SetStateAction<string>>;
  handleClear: () => void;
  enterpriseOfferAction?: React.ReactNode;
}

export default function PlanFilters({
  searchInput,
  setSearchInput,
  handleClear,
  enterpriseOfferAction,
}: PlanFiltersProps) {
  return (
    <section className="mt-6 px-4 lg:px-10">
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            size={16}
          />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by plan name..."
            className="pl-9 pr-9 bg-transparent border border-input"
          />
          {searchInput && (
            <button
              type="button"
              onClick={handleClear}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {enterpriseOfferAction}
          <Button asChild className="bg-maroon hover:bg-maroon-dark">
            <Link to="/admin/plans/new">
              <Plus className="w-4 h-4" />
              Add Plan
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
