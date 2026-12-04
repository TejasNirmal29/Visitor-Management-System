import { useRef } from "react";
import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useReactToPrint } from "react-to-print";
import { Download, ArrowLeft, ShieldCheck } from "lucide-react";
import { getPublicAssetUrl } from "@/lib/utils/helperFunctions";

export interface LegalSectionLink {
  id: string;
  label: string;
}

interface LegalDocumentLayoutProps {
  title: string;
  subtitle: string;
  version: string;
  lastUpdated: string;
  documentFileName: string;
  sections: LegalSectionLink[];
  children: ReactNode;
}

export default function LegalDocumentLayout({
  title,
  subtitle,
  version,
  lastUpdated,
  documentFileName,
  sections,
  children,
}: LegalDocumentLayoutProps) {
  const { pathname } = useLocation();
  const printRef = useRef<HTMLDivElement>(null);

  const handleDownloadPdf = useReactToPrint({
    contentRef: printRef,
    documentTitle: documentFileName,
    pageStyle: `
      @page {
        size: A4;
        margin: 18mm 16mm;
      }
      @media print {
        body {
          -webkit-print-color-adjust: exact;
          print-color-adjust: exact;
          background: #ffffff !important;
        }
      }
    `,
  });

  const isTerms = pathname === "/terms";
  const isPrivacy = pathname === "/privacy";

  return (
    <div className="min-h-screen bg-[#faf7f8] text-[#231b20] flex flex-col">
      {/* Top Branded Bar */}
      <header
        className="print:hidden sticky top-0 z-30 border-b border-maroon-dark/30 text-white shadow-sm"
        style={{
          background:
            "linear-gradient(135deg, var(--color-maroon-dark) 0%, var(--color-maroon) 100%)",
        }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="flex items-center gap-2.5 overflow-hidden p-1 rounded-full bg-white shadow-xs transition-colors"
              aria-label="Iravya VisitMi Home"
            >
              <img
                src={getPublicAssetUrl("/logo.png")}
                alt="Iravya logo"
                className="h-8 w-auto object-contain"
              />
            </Link>
            <Link to="/">
            <p className="text-2xl">Iravya</p>
            </Link>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <nav aria-label="Legal documents" className="flex items-center gap-1 bg-black/20 p-1 rounded-lg">
              <Link
                to="/terms"
                className={`px-3 py-1.5 rounded-md text-xs text-white sm:text-sm font-medium transition-colors ${
                  isTerms
                    ? "bg-gold  font-semibold shadow-xs"
                    : " hover:text-white hover:bg-white/10"
                }`}
              >
                Terms of Service
              </Link>
              <Link
                to="/privacy"
                className={`px-3 py-1.5 rounded-md text-xs text-white sm:text-sm font-medium transition-colors ${
                  isPrivacy
                    ? "bg-gold font-semibold shadow-xs"
                    : " hover:text-white hover:bg-white/10"
                }`}
              >
                Privacy Policy
              </Link>
            </nav>

            <button
              type="button"
              onClick={() => handleDownloadPdf()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white text-maroon hover:bg-gold hover:text-white px-3 py-1.5 text-xs sm:text-sm font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Download PDF</span>
              <span className="sm:hidden">PDF</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="lg:grid lg:grid-cols-[240px_1fr] lg:gap-10 items-start">
          {/* Sticky Desktop Sidebar TOC */}
          <aside className="hidden lg:block sticky top-24 print:hidden">
            <div className="rounded-xl bg-white border border-maroon/15 p-4 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-maroon mb-3 pb-2 border-b border-maroon/10">
                <ShieldCheck className="w-4 h-4 text-gold-dark" />
                On This Page
              </div>
              <nav aria-label="Section navigation">
                <ul className="space-y-1.5 text-xs">
                  {sections.map((section) => (
                    <li key={section.id}>
                      <a
                        href={`#${section.id}`}
                        className="block py-1 px-2 rounded-md text-slate-600 hover:text-maroon hover:bg-maroon/5 transition-colors leading-snug"
                      >
                        {section.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>

              <div className="mt-4 pt-3 border-t border-maroon/10">
                <button
                  type="button"
                  onClick={() => handleDownloadPdf()}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-maroon/25 text-maroon hover:bg-maroon hover:text-white px-3 py-2 text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download as PDF
                </button>
              </div>
            </div>
          </aside>

          {/* Printable Legal Document */}
          <article
            ref={printRef}
            className="bg-white rounded-2xl border border-maroon/15 shadow-sm p-6 sm:p-10 print:border-0 print:shadow-none print:p-0"
          >
            {/* Document Header (also appears in PDF) */}
            <header className="border-b-2 border-maroon/15 pb-6 mb-8">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                

                <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 px-3 py-1 rounded-full">
                  Version <strong className="text-maroon">{version}</strong> • Last Updated:{" "}
                  <strong>{lastUpdated}</strong>
                </div>
              </div>

              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-maroon-dark">
                {title}
              </h1>
              <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
                {subtitle}
              </p>

              {/* Mobile TOC */}
              <nav
                aria-label="Mobile section navigation"
                className="lg:hidden print:hidden mt-6 rounded-xl bg-[#faf7f8] border border-maroon/15 p-4"
              >
                <p className="text-xs font-bold uppercase tracking-wider text-maroon mb-2">
                  Contents
                </p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                  {sections.map((section) => (
                    <li key={section.id}>
                      <a
                        href={`#${section.id}`}
                        className="text-maroon hover:underline font-medium"
                      >
                        {section.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            </header>

            {/* Body */}
            <div className="space-y-8 text-sm sm:text-[15px] leading-relaxed text-[#231b20]">
              {children}
            </div>

            {/* Document Footer */}
            <footer className="mt-12 pt-6 border-t border-maroon/15 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-maroon">Iravya</span>
                <span>•</span>
                <span>VisitMi Visitor Management System</span>
                <span>•</span>
                <span>© {new Date().getFullYear()} All rights reserved.</span>
              </div>
              <div className="print:hidden flex items-center gap-4">
                <Link
                  to={isTerms ? "/privacy" : "/terms"}
                  className="text-maroon hover:underline font-semibold"
                >
                  {isTerms ? "Privacy Policy" : "Terms of Service"}
                </Link>
                <Link
                  to="/"
                  className="inline-flex items-center gap-1 text-slate-600 hover:text-maroon"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to VisitMi
                </Link>
              </div>
            </footer>
          </article>
        </div>
      </main>
    </div>
  );
}
