import { useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Copy, Download, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { notify as toast } from "@/lib/utils/toasts";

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
  organizationName?: string;
};

export default function OrgPublicLinks({
  links,
  slug = "",
  className = "",
  showEmployeePreschedule = true,
  organizationName = "VisitMI",
}: OrgPublicLinksProps) {
  const visitorQrRef = useRef<HTMLDivElement>(null);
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

  const visitorRow = rows.find((row) => row.key === "visitor");

  function downloadVisitorQr() {
    const svg = visitorQrRef.current?.querySelector("svg");
    if (!svg || !visitorRow) {
      toast.error("Could not create the visitor check-in QR code");
      return;
    }

    const namespace = "http://www.w3.org/2000/svg";
    const poster = document.createElementNS(namespace, "svg");
    poster.setAttribute("xmlns", namespace);
    poster.setAttribute("width", "210mm");
    poster.setAttribute("height", "297mm");
    poster.setAttribute("viewBox", "0 0 210 297");

    const addShape = (
      tag: "rect" | "line",
      attributes: Record<string, string>,
    ) => {
      const shape = document.createElementNS(namespace, tag);
      Object.entries(attributes).forEach(([key, value]) =>
        shape.setAttribute(key, value),
      );
      poster.appendChild(shape);
      return shape;
    };
    const addText = (
      value: string,
      x: number,
      y: number,
      size: number,
      color: string,
      weight = "400",
    ) => {
      const text = document.createElementNS(namespace, "text");
      text.setAttribute("x", String(x));
      text.setAttribute("y", String(y));
      text.setAttribute("text-anchor", "middle");
      text.setAttribute("font-family", '"Times New Roman", Times, serif');
      text.setAttribute("font-size", `${size}px`);
      text.setAttribute("font-weight", weight);
      text.setAttribute("fill", color);
      text.textContent = value;
      poster.appendChild(text);
      return text;
    };

    addShape("rect", { x: "0", y: "0", width: "210", height: "297", fill: "#f7f3f4" });
    addShape("rect", {
      x: "10", y: "10", width: "190", height: "277", rx: "6",
      fill: "#ffffff", stroke: "#e6d7dc", "stroke-width": "0.6",
    });
    addShape("rect", { x: "10", y: "10", width: "190", height: "54", rx: "6", fill: "#6f142b" });
    addShape("rect", { x: "10", y: "56", width: "190", height: "8", fill: "#6f142b" });
    addText("VISITOR CHECK-IN", 105, 34, 9, "#ffffff", "700");
    const displayOrganizationName = organizationName.trim() || "VisitMI";
    const organizationTitle = addText(
      displayOrganizationName,
      105,
      49,
      displayOrganizationName.length > 32 ? 3.8 : 5,
      "#f7e9ed",
      "600",
    );
    if (displayOrganizationName.length > 32) {
      organizationTitle.setAttribute("textLength", "170");
      organizationTitle.setAttribute("lengthAdjust", "spacingAndGlyphs");
    }
    addText("Scan this code to start your visit", 105, 68, 4, "#3f0b1a", "500");

    addShape("rect", {
      x: "19", y: "73", width: "172", height: "172", rx: "4",
      fill: "#ffffff", stroke: "#eadde1", "stroke-width": "0.8",
    });
    const qrImage = document.createElementNS(namespace, "svg");
    qrImage.setAttribute("x", "25");
    qrImage.setAttribute("y", "79");
    qrImage.setAttribute("width", "160");
    qrImage.setAttribute("height", "160");
    qrImage.setAttribute("viewBox", svg.getAttribute("viewBox") ?? "0 0 49 49");
    qrImage.setAttribute("preserveAspectRatio", "xMidYMid meet");
    qrImage.setAttribute("shape-rendering", "crispEdges");
    Array.from(svg.childNodes).forEach((node) =>
      qrImage.appendChild(node.cloneNode(true)),
    );
    poster.appendChild(qrImage);

    addText("SCAN TO CHECK IN", 105, 250, 5.5, "#6f142b", "700");
    addText("1. Open your phone camera", 105, 257, 3.6, "#3f0b1a", "500");
    addText("2. Point it at the QR code", 105, 263, 3.6, "#3f0b1a", "500");
    addText("3. Complete the visitor form", 105, 269, 3.6, "#3f0b1a", "500");
    addShape("line", { x1: "27", y1: "272", x2: "183", y2: "272", stroke: "#eadde1", "stroke-width": "0.6" });
    addText("Check-in link", 105, 277, 2.8, "#7a6870", "600");
    const urlLines = visitorRow.url.match(/.{1,56}/g) ?? [visitorRow.url];
    urlLines.slice(0, 2).forEach((line, index) =>
      addText(line, 105, 281 + index * 3, 2.4, "#3f0b1a"),
    );

    const svgBlob = new Blob([new XMLSerializer().serializeToString(poster)], {
      type: "image/svg+xml;charset=utf-8",
    });
    const downloadUrl = URL.createObjectURL(svgBlob);
    const anchor = document.createElement("a");
    const safeSlug = slug.replace(/[^a-z0-9-]+/gi, "-").replace(/^-|-$/g, "");
    anchor.href = downloadUrl;
    anchor.download = `visitmi-check-in${safeSlug ? `-${safeSlug}` : ""}-A4.svg`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    toast.success("A4 visitor check-in poster downloaded");
  }

  return (
    <div
      className={`bg-white border rounded-2xl p-4 lg:p-5 space-y-3 ${className}`}
    >
      <div className="flex items-start gap-2">
        <Link2 size={18} className="text-maroon shrink-0 mt-0.5" />
        <div>
          <h3 className="font-semibold text-gray-800 text-sm">Public links</h3>
          <p className="text-xs text-muted-foreground">
            These URLs are tied to this organization. Copy a link or download
            the A4 visitor check-in poster for your reception area.
          </p>
        </div>
      </div>

      {visitorRow && (
        <div aria-hidden="true" className="absolute -left-[10000px] top-0">
          <div ref={visitorQrRef}>
            <QRCodeSVG
              value={visitorRow.url}
              size={640}
              level="H"
              includeMargin
              fgColor="#3f0b1a"
              bgColor="#ffffff"
            />
          </div>
        </div>
      )}

      <ul className="space-y-2.5">
        {rows.map((row) => (
          <li
            key={row.key}
            className="flex flex-col sm:flex-row sm:items-center gap-2 border rounded-xl px-3 py-2.5"
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-gray-800">{row.label}</p>
              <p className="text-[11px] text-muted-foreground">{row.hint}</p>
              <p className="text-xs text-gray-500 break-all mt-1">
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
            {row.key === "visitor" && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0 gap-1.5 self-start sm:self-center"
                onClick={downloadVisitorQr}
              >
                <Download size={14} />
                Download A4 poster
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
