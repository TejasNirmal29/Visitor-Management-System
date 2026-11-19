import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Filter } from "lucide-react";

export type ColumnFilterOption = {
  value: string;
  label: string;
};

type ColumnFilterMenuProps = {
  label: string;
  value: string;
  options: ColumnFilterOption[];
  onValueChange: (value: string) => void;
  contentClassName?: string;
};

export function ColumnFilterMenu({
  label,
  value,
  options,
  onValueChange,
  contentClassName = "w-48",
}: ColumnFilterMenuProps) {
  const isFiltered = Boolean(value && value !== "all" && value !== "undefined");

  return (
    <div className="flex items-center gap-1.5">
      <span>{label}</span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className={
              isFiltered
                ? "text-maroon bg-maroon/10 hover:bg-maroon/20 hover:text-maroon"
                : "text-maroon"
            }
            aria-label={`Filter ${label.toLowerCase()}`}
            title={`Filter ${label.toLowerCase()}`}
          >
            <Filter
              aria-hidden="true"
              className={`size-3 ${isFiltered ? "fill-current" : ""}`}
            />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className={`${contentClassName} max-h-72 overflow-y-auto border bg-white shadow-md`}>
          <DropdownMenuRadioGroup value={value} onValueChange={onValueChange}>
            {options.map((option) => (
              <DropdownMenuRadioItem key={option.value} value={option.value} className="text-xs">
                {option.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
