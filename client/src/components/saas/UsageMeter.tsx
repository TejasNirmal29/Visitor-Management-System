type UsageMeterProps = {
  label: string;
  used: number;
  limit: number | null;
  unit?: string;
};

export default function UsageMeter({
  label,
  used,
  limit,
  unit = "",
}: UsageMeterProps) {
  const pct =
    limit == null || limit === 0
      ? 0
      : Math.min(100, Math.round((used / limit) * 100));
  const limitLabel =
    limit == null ? "Unlimited" : `${limit.toLocaleString()}${unit}`;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium text-gray-700">{label}</span>
        <span className="text-xs text-muted-foreground whitespace-nowrap">
          {used.toLocaleString()}
          {unit} / {limitLabel}
          {limit != null ? ` (${pct}%)` : ""}
        </span>
      </div>
      {limit != null ? (
        <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              pct >= 90
                ? "bg-red-500"
                : pct >= 75
                  ? "bg-amber-500"
                  : "bg-maroon"
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      ) : (
        <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
          <div className="h-full w-1/4 rounded-full bg-maroon/40" />
        </div>
      )}
    </div>
  );
}
