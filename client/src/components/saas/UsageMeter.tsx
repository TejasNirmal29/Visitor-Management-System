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
  const isOverLimit = limit != null && limit > 0 && used > limit;
  const actualPct =
    limit == null || limit === 0
      ? 0
      : Math.round((used / limit) * 100);
  const barPct = Math.min(100, actualPct);
  const limitLabel =
    limit == null ? "Unlimited" : `${limit.toLocaleString()}${unit}`;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-sm">
        <div className="flex items-center gap-2">
          <span className="font-medium text-gray-700">{label}</span>
          {isOverLimit && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-rose-100 text-rose-700 border border-rose-200">
              Exceeded by {(used - limit).toLocaleString()}{unit}
            </span>
          )}
        </div>
        <span
          className={`text-xs whitespace-nowrap ${
            isOverLimit ? "font-semibold text-rose-600" : "text-muted-foreground"
          }`}
        >
          {used.toLocaleString()}
          {unit} / {limitLabel}
          {limit != null ? ` (${actualPct}%)` : ""}
        </span>
      </div>
      {limit != null ? (
        <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              isOverLimit
                ? "bg-rose-600"
                : barPct >= 90
                  ? "bg-red-500"
                  : barPct >= 75
                    ? "bg-amber-500"
                    : "bg-maroon"
            }`}
            style={{ width: `${barPct}%` }}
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
