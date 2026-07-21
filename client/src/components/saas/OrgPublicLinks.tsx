import { Copy, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export function getOrgPublicLinks(slug: string) {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "";
  return {
    visitorCheckIn: `${origin}/visitor-check-in/${slug}`,
    employeePreschedule: `${origin}/employee/${slug}`,
  };
}

async function copyText(label: string, url: string) {
  try {
    await navigator.clipboard.writeText(url);
    toast.success(`${label} link copied`);
  } catch {
    toast.error("Could not copy link");
  }
}

function describeLink(url: string) {
  if (url.includes("/visitor-check-in/")) {
    return {
      key: "visitor",
      label: "Visitor check-in",
      hint: "Lobby QR / walk-in visitors",
    };
  }
  if (url.includes("/employee/")) {
    return {
      key: "employee",
      label: "Employee pre-schedule",
      hint: "Share with employees / HR",
    };
  }
  return {
    key: url,
    label: "Public link",
    hint: "Organization public URL",
  };
}

type OrgPublicLinksProps = {
  /** Prefer API `links` array when available */
  links?: string[];
  /** Fallback when `links` is not provided (e.g. settings page) */
  slug?: string;
  className?: string;
  /**
   * Only used with `slug` fallback.
   * Employee pre-schedule is a plan feature (`pre_schedule_check_in`).
   */
  showEmployeePreschedule?: boolean;
};

export default function OrgPublicLinks({
  links,
  slug = "",
  className = "",
  showEmployeePreschedule = true,
}: OrgPublicLinksProps) {
  const rows =
    links && links.length > 0
      ? links.map((url) => ({ ...describeLink(url), url }))
      : (() => {
          const generated = getOrgPublicLinks(slug);
          return [
            {
              key: "visitor",
              label: "Visitor check-in",
              hint: "Lobby QR / walk-in visitors",
              url: generated.visitorCheckIn,
            },
            ...(showEmployeePreschedule
              ? [
                  {
                    key: "employee",
                    label: "Employee pre-schedule",
                    hint: "Share with employees / HR",
                    url: generated.employeePreschedule,
                  },
                ]
              : []),
          ];
        })();

  if (rows.length === 0) return null;

  return (
    <div
      className={`bg-white border rounded-2xl p-4 lg:p-5 space-y-3 ${className}`}
    >
      <div className="flex items-start gap-2">
        <Link2 size={18} className="text-maroon shrink-0 mt-0.5" />
        <div>
          <h3 className="font-semibold text-gray-800 text-sm">Public links</h3>
          <p className="text-xs text-muted-foreground">
            These URLs are tied to this organization. Share or print as QR for
            facilities and HR.
          </p>
        </div>
      </div>

      <ul className="space-y-2.5">
        {rows.map((row) => (
          <li
            key={row.key}
            className="flex flex-col sm:flex-row sm:items-center gap-2 border rounded-xl px-3 py-2.5"
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-gray-800">{row.label}</p>
              <p className="text-[11px] text-muted-foreground">{row.hint}</p>
              <p className="text-xs text-gray-500 break-all mt-1 font-mono">
                {row.url}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0 gap-1.5 self-start sm:self-center"
              onClick={() => copyText(row.label, row.url)}
            >
              <Copy size={14} />
              Copy
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
