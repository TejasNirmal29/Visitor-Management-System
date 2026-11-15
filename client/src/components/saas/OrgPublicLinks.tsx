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
  organizationName = "Visit MI",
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
      tag: "rect" | "line" | "path",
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
      fontFamily = '"Times New Roman", Times, serif',
      anchor = "middle",
    ) => {
      const text = document.createElementNS(namespace, "text");
      text.setAttribute("x", String(x));
      text.setAttribute("y", String(y));
      text.setAttribute("text-anchor", anchor);
      text.setAttribute("font-family", fontFamily);
      text.setAttribute("font-size", `${size}px`);
      text.setAttribute("font-weight", weight);
      text.setAttribute("fill", color);
      text.textContent = value;
      poster.appendChild(text);
      return text;
    };

    const style = document.createElementNS(namespace, "style");
    style.textContent = `
      text, tspan {
        font-family: "Times New Roman", Times, serif;
        letter-spacing: normal;
      }
      .url-text {
        font-family: ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", "Courier New", monospace !important;
        letter-spacing: normal;
      }
    `;
    poster.appendChild(style);

    addShape("rect", { x: "0", y: "0", width: "210", height: "297", fill: "#f7f3f4" });
    addShape("rect", {
      x: "10", y: "10", width: "190", height: "277", rx: "8",
      fill: "#ffffff", stroke: "#e6d7dc", "stroke-width": "0.6",
    });
    // Top maroon banner (rounded only at top corners, perfectly flat at bottom)
    addShape("path", {
      d: "M 10 18 A 8 8 0 0 1 18 10 L 192 10 A 8 8 0 0 1 200 18 L 200 44 L 10 44 Z",
      fill: "#6f142b",
    });

    
    const derivedSlug = slug.trim() || (visitorRow?.url ? visitorRow.url.split("/").filter(Boolean).pop() || "" : "");
    const safeSlug = derivedSlug.replace(/[^a-z0-9-]+/gi, "-").replace(/^-|-$/g, "");
    const displayOrganizationName =
      (organizationName && organizationName !== "Visit MI" ? organizationName.trim() : "") ||
      organizationName?.trim() ||
      (derivedSlug ? derivedSlug.charAt(0).toUpperCase() + derivedSlug.slice(1) : "") ||
      "Visit MI";
    const headerFontSize =
      displayOrganizationName.length > 34
        ? 5.0
        : displayOrganizationName.length > 26
        ? 5.8
        : 6.5;

    const organizationTitle = addText(
      displayOrganizationName,
      105,
      22.5,
      headerFontSize,
      "#ffffff",
      "700",
      undefined,
      "middle",
    );

    addText(
      "VISITOR CHECK-IN",
      105,
      35,
      headerFontSize,
      "#ffffff",
      "700",
      undefined,
      "middle",
    );

    if (displayOrganizationName.length > 34) {
      organizationTitle.setAttribute("textLength", "170");
      organizationTitle.setAttribute("lengthAdjust", "spacingAndGlyphs");
    }
    // addText("Scan this QR code to start your visit", 105, 51, 3.6, "#4a1222", "500");

    addShape("rect", {
      x: "28", y: "57", width: "154", height: "152", rx: "8",
      fill: "#ffffff", stroke: "#eadde1", "stroke-width": "0.8",
    });
    const qrImage = document.createElementNS(namespace, "svg");
    qrImage.setAttribute("x", "35");
    qrImage.setAttribute("y", "63");
    qrImage.setAttribute("width", "140");
    qrImage.setAttribute("height", "140");
    qrImage.setAttribute("viewBox", svg.getAttribute("viewBox") ?? "0 0 49 49");
    qrImage.setAttribute("preserveAspectRatio", "xMidYMid meet");
    qrImage.setAttribute("shape-rendering", "crispEdges");
    Array.from(svg.childNodes).forEach((node) =>
      qrImage.appendChild(node.cloneNode(true)),
    );
    poster.appendChild(qrImage);

    // Instructions & link card
    addShape("rect", {
      x: "20", y: "216", width: "170", height: "40", rx: "8",
      fill: "#faf6f7", stroke: "#eadde1", "stroke-width": "0.6",
    });
    addText("SCAN TO CHECK IN", 105, 224.5, 5.0, "#6f142b", "700", undefined, "middle");

    // Action-oriented steps separated by arrows (no dots, no numbers, perfectly aligned)
    const stepsText = addText("", 105, 232.5, 3.6, "#2b1b20", "600");
    const appendStepTspan = (label: string, isArrow = false) => {
      const tspan = document.createElementNS(namespace, "tspan");
      tspan.textContent = label;
      if (isArrow) {
        tspan.setAttribute("fill", "#6f142b");
        tspan.setAttribute("font-weight", "700");
      } else {
        tspan.setAttribute("fill", "#3f0b1a");
        tspan.setAttribute("font-weight", "600");
      }
      stepsText.appendChild(tspan);
    };

    appendStepTspan("Open Camera");
    appendStepTspan("   →   ", true);
    appendStepTspan("Scan QR Code");
    appendStepTspan("   →   ", true);
    appendStepTspan("Complete Visitor Form");

    addShape("line", { x1: "35", y1: "237.5", x2: "175", y2: "237.5", stroke: "#e8d8dd", "stroke-width": "0.5" });
    addText("Check-in link", 105, 243, 2.8, "#7a6870", "600", undefined, "middle");

    // Clean single-line URL with natural monospace font, no stretching
    const urlCharCount = visitorRow.url.length;
    const urlFontSize =
      urlCharCount > 80
        ? Math.max(2.0, 150 / (urlCharCount * 0.65)).toFixed(2)
        : urlCharCount > 60
        ? "2.8"
        : "3.2";
    const urlText = addText(
      visitorRow.url,
      105,
      249.5,
      Number(urlFontSize),
      "#6f142b",
      "600",
      'ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", "Courier New", monospace',
    );
    urlText.setAttribute("class", "url-text");
    if (urlCharCount > 85) {
      urlText.setAttribute("textLength", "150");
      urlText.setAttribute("lengthAdjust", "spacingAndGlyphs");
    }

    addText("Powered by Iravya", 105, 264, 3.0, "#8a777e", "500");

    const svgBlob = new Blob([new XMLSerializer().serializeToString(poster)], {
      type: "image/svg+xml;charset=utf-8",
    });
    const downloadUrl = URL.createObjectURL(svgBlob);
    const anchor = document.createElement("a");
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
