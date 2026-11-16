import { TrendingUp, TrendingDown } from "lucide-react";
import type { ReactNode } from "react";

interface MetricCardProps {
  label: string;
  value: string | number;
  sub?: string;
  delta?: number;          // positive = up (good), negative = down (bad)
  deltaInvert?: boolean;   // true = negative delta is actually good (e.g. wait time)
  icon?: ReactNode;
}

export default function MetricCard({ label, value, sub, delta, deltaInvert, icon }: MetricCardProps) {
  const isPositive = deltaInvert ? (delta ?? 0) < 0 : (delta ?? 0) > 0;
  const isNeutral  = delta === undefined;

  return (
    <div className="bg-muted/50 rounded-xl p-3 sm:p-4 flex flex-col gap-1 min-w-0">
      {icon && <div className="mb-0.5 sm:mb-1 text-muted-foreground">{icon}</div>}
      <p className="text-[10px] sm:text-[11px] uppercase tracking-wider text-muted-foreground font-medium leading-none truncate" title={label}>
        {label}
      </p>
      <p className="text-2xl sm:text-[28px] font-semibold text-foreground leading-tight tracking-tight truncate">
        {value}
      </p>
      {(sub || delta !== undefined) && (
        <div className="flex items-center gap-1 mt-0.5 min-w-0">
          {!isNeutral && (
            isPositive
              ? <TrendingUp size={11} className="text-green-600 flex-shrink-0" />
              : <TrendingDown size={11} className="text-red-500 flex-shrink-0" />
          )}
          <p className={`text-[10px] sm:text-[11px] font-medium leading-none truncate ${
            isNeutral ? "text-muted-foreground" :
            isPositive ? "text-green-700" : "text-red-500"
          }`} title={sub}>
            {sub}
          </p>
        </div>
      )}
    </div>
  );
}