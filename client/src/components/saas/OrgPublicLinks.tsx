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

type OrgPublicLinksProps = {
  slug: string;
  /** Compact card for embedding in settings / detail pages */
  className?: string;
  /**
   * Employee pre-schedule is a plan feature (`pre_schedule_check_in`).
   * Basic does not include it — hide the link when false.
   */
  showEmployeePreschedule?: boolean;
};

export default function OrgPublicLinks({
  slug,
  className = "",
  showEmployeePreschedule = true,
}: OrgPublicLinksProps) {
  const links = getOrgPublicLinks(slug);

  const rows = [
    {
      key: "visitor",
      label: "Visitor check-in",
      hint: "Lobby QR / walk-in visitors",
      url: links.visitorCheckIn,
    },
    ...(showEmployeePreschedule
      ? [
          {
            key: "employee",
            label: "Employee pre-schedule",
            hint: "Share with employees / HR",
            url: links.employeePreschedule,
          },
        ]
      : []),
  ];

  return (
    <div
      className={`bg-white border rounded-2xl p-4 lg:p-5 space-y-3 ${className}`}
    >
      <div className="flex items-start gap-2">
        <Link2 size={18} className="text-maroon shrink-0 mt-0.5" />
        <div>
          <h3 className="font-semibold text-gray-800 text-sm">Public links</h3>
          <p className="text-xs text-muted-foreground">
            {showEmployeePreschedule
              ? "These URLs are tied to this organization’s slug. Share or print as QR for facilities and HR."
              : "This URL is tied to this organization’s slug. Share or print as a QR for facilities."}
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
