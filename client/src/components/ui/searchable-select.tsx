import { useMemo, useRef, useState } from "react";
import { Check, ChevronsUpDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export type SearchableSelectOption = {
  value: string;
  label: string;
  description?: string;
};

type SearchableSelectProps = {
  value: string;
  options: SearchableSelectOption[];
  onValueChange: (value: string) => void;
  placeholder: string;
  searchPlaceholder?: string;
  emptyMessage?: React.ReactNode;
  ariaLabel: string;
  disabled?: boolean;
  invalid?: boolean;
  triggerClassName?: string;
  minContentWidth?: number;
  onSearchChange?: (search: string) => void;
  isLoading?: boolean;
  loadingMessage?: string;
};

export function SearchableSelect({
  value,
  options,
  onValueChange,
  placeholder,
  searchPlaceholder = "Search…",
  emptyMessage = "No results found.",
  ariaLabel,
  disabled = false,
  invalid = false,
  triggerClassName = "",
  minContentWidth,
  onSearchChange,
  isLoading = false,
  loadingMessage = "Searching…",
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [menuWidth, setMenuWidth] = useState<number>();
  const selectedOption = options.find((option) => option.value === value);
  const filteredOptions = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return options;
    return options.filter((option) =>
      `${option.label} ${option.description ?? ""}`.toLocaleLowerCase().includes(query),
    );
  }, [options, search]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) setMenuWidth(triggerRef.current?.getBoundingClientRect().width);
    else {
      setSearch("");
      onSearchChange?.("");
    }
    setOpen(nextOpen);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          ref={triggerRef}
          type="button"
          variant="outline"
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-invalid={invalid}
          disabled={disabled}
          className={`h-10 w-full justify-between gap-2 rounded-md border border-[#e8e8f0] bg-[#fafafa] px-3 text-left text-sm font-normal text-[#1a1a2e] hover:bg-[#f5f5f7] ${triggerClassName}`}
        >
          <span className={`truncate ${selectedOption ? "" : "text-muted-foreground"}`}>
            {selectedOption?.label ?? placeholder}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={4}
        style={menuWidth ? {
          width: Math.max(menuWidth, minContentWidth ?? 0),
          maxWidth: "calc(100vw - 2rem)",
        } : undefined}
        className="z-[70] max-w-[calc(100vw-2rem)] gap-1 rounded-md border border-[#e8e8f0] bg-white p-1 shadow-lg"
      >
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            aria-label={searchPlaceholder}
            value={search}
            onChange={(event) => {
              const nextSearch = event.target.value;
              setSearch(nextSearch);
              onSearchChange?.(nextSearch);
            }}
            placeholder={searchPlaceholder}
            className="h-8 border-0 bg-transparent pl-8 text-sm shadow-none focus-visible:ring-0"
          />
        </div>
        <div role="listbox" aria-label={ariaLabel} className="max-h-56 overflow-y-auto">
          {isLoading ? <p className="px-2 py-3 text-center text-sm text-muted-foreground">{loadingMessage}</p>
            : filteredOptions.length ? filteredOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={option.value === value}
              onClick={() => {
                onValueChange(option.value);
                handleOpenChange(false);
              }}
              className={`flex min-h-8 w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none ${option.description ? "items-start" : ""}`}
            >
              <Check className={`size-4 shrink-0 ${option.value === value ? "opacity-100" : "opacity-0"}`} />
              <span className={`min-w-0 flex-1 ${option.description ? "" : "truncate"}`}>
                <span className="block">{option.label}</span>
                {option.description && <span className="block break-all text-xs text-muted-foreground">{option.description}</span>}
              </span>
            </button>
          )) : (
            <div className="px-3 py-3 text-center text-sm text-muted-foreground">
              {typeof emptyMessage === "string" ? <p>{emptyMessage}</p> : emptyMessage}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
