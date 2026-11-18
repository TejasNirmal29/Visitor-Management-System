import { lazy, Suspense, useState } from "react";
import {
  ArrowRight,
  Lock,
} from "lucide-react";
import { useParams } from "react-router-dom";
import VisitorForm from "./VisitorForm";
import { Button } from "../ui/button";
import VisitBookSuccess from "./VisitBookSuccess";
import CheckInQRCode from "./CheckInQRCode";
import { getPublicAssetUrl } from "@/lib/utils/helperFunctions";
import RequireValidOrgSlug from "@/components/RequireValidOrgSlug";
import type { CheckSlugOrganization } from "@/lib/features/visitor-check-in/visitorApi";

const FaceCapture = lazy(() => import("@/components/visitor/FaceCapture"));

function VisitorCheckInContent({
  slug,
  org,
}: {
  slug: string;
  org: CheckSlugOrganization;
}) {
  const [isMobile] = useState(
    () =>
      window.innerWidth < 768 ||
      /Android|iPhone|iPad|iPod|Opera Mini|IEMobile|WPDesktop/i.test(
        navigator.userAgent,
      ),
  );
  const [phase, setPhase] = useState<"qr" | "camera" | "form" | "done">(
    isMobile ? "camera" : "qr",
  );
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);

  return (
    <section
      className="
    relative flex min-h-screen items-center justify-center
    overflow-hidden px-3 py-3 sm:px-4 sm:py-6
"
      style={{
        background: `
    radial-gradient(
      circle at 50% 0%,
      var(--color-maroon) 0%,
      var(--color-maroon-dark) 100%
    )
  `,
      }}
    >
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-40 h-96 w-96 rounded-full bg-pink-400/10 blur-3xl" />
        <div className="absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-pink-300/10 blur-3xl" />
      </div>

      <div
        className="
        relative z-10
        flex w-full max-w-xl flex-col
        overflow-hidden rounded-2xl border border-gray-200
        bg-white shadow-2xl
    "
        style={{ minHeight: phase === "form" ? undefined : "80vh" }}
      >
        <div className="flex h-full flex-col">
          <div
            className="
    shrink-0
    flex items-center justify-between
    border-b border-gray-100
    p-2
    bg-white
"
          >
            <div className="flex items-center gap-2">
              <img
                src={getPublicAssetUrl("/iravya-logo.png")}
                alt="Iravya logo"
                width={100}
                height={100}
                loading="eager"
                decoding="async"
                className="text-center mx-auto"
              />
            </div>

            <div
              className="
                            rounded-full border border-emerald-100
                            bg-emerald-50 px-3 py-1
                            text-xs font-medium text-emerald-700
                        "
            >
              Secure
            </div>
          </div>

          <div
            className="
    flex-1 overflow-y-auto overflow-x-hidden
    px-4 py-6 sm:px-6
"
          >
            {phase === "qr" && (
              <div
                className="
    flex min-h-full flex-col
    items-center justify-center
    space-y-5
"
              >
                <div className="text-center">
                  <p className="text-sm font-medium text-[#8b1a30]">
                    Welcome to {org.name}
                  </p>

                  <h1
                    className="
                                        mt-1 text-2xl font-bold tracking-tight
                                        text-gray-900
                                    "
                  >
                    Check in for your visit
                  </h1>

                  <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-gray-500">
                    Tap to check-in your visit and notify your host.
                  </p>
                </div>

                <div className="space-y-3 text-center">
                  <Button
                    onClick={() => setPhase("camera")}
                    className="
                                        min-w-xs rounded-full text-sm font-semibold
                                        shadow-lg transition-all duration-200
                                        hover:scale-[1.01]
                                        active:scale-[0.99]
                                    "
                    style={{
                      background:
                        "linear-gradient(135deg, #8b1a30 0%, #6b1223 100%)",
                    }}
                  >
                    <span className="flex items-center gap-2">
                      Start Check-In
                      <ArrowRight size={18} />
                    </span>
                  </Button>

                  <p className="text-center text-xs text-gray-400">
                    Takes less than a minute
                  </p>
                </div>

                <div className="flex items-center gap-3 max-w-sm justify-center mx-auto">
                  <div className="h-px flex-1 bg-gray-200" />
                  <span className="text-xs text-gray-400">OR</span>
                  <div className="h-px flex-1 bg-gray-200" />
                </div>

                <CheckInQRCode />

                <div
                  className="
                                    flex items-center justify-center gap-2
                                    rounded-xl border border-gray-100
                                    bg-gray-100 px-4 py-2
                                "
                >
                  <Lock size={15} className="text-gray-500" />
                  <p className="text-xs text-gray-500">
                    Your information is encrypted and secure
                  </p>
                </div>
              </div>
            )}

            {phase === "camera" && (
              <Suspense
                fallback={
                  <div className="flex items-center justify-center py-10">
                    Loading camera...
                  </div>
                }
              >
                <FaceCapture
                  onBack={() => setPhase("qr")}
                  onSkip={
                    org.checkin_form_config?.require_visitor_photo === false
                      ? () => setPhase("form")
                      : undefined
                  }
                  onComplete={(file, preview) => {
                    setCapturedFile(file);
                    setCapturedImage(preview);
                    setPhase("form");
                  }}
                  centered
                />
              </Suspense>
            )}

            {phase === "form" && (
              <VisitorForm
                slug={slug}
                setPhase={setPhase}
                capturedImage={capturedImage}
                capturedFile={capturedFile}
                checkinConfig={org.checkin_form_config}
              />
            )}

            {phase === "done" && <VisitBookSuccess setPhase={setPhase} />}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function VisitorCheckIn() {
  const { slug } = useParams<{ slug: string }>();

  return (
    <RequireValidOrgSlug slug={slug}>
      {(org) => <VisitorCheckInContent slug={org.slug} org={org} />}
    </RequireValidOrgSlug>
  );
}
