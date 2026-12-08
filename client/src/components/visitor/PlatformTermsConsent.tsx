import { useState } from "react";
import { ShieldCheck, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const PLATFORM_TERMS_VERSION = "1.0";

type PlatformTermsConsentProps = {
  id: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  error?: string;
  organizationName?: string | null;
};

export function PlatformTermsConsent({
  id,
  checked,
  onCheckedChange,
  error,
  organizationName,
}: PlatformTermsConsentProps) {
  const [open, setOpen] = useState(false);
  const hostLabel = organizationName?.trim() || "the Host Organization";

  return (
    <>
      <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4 transition-all">
        <div className="flex items-start gap-3">
          <input
            type="checkbox"
            id={id}
            checked={checked}
            onChange={(e) => onCheckedChange(e.target.checked)}
            className="mt-0.5 size-4 shrink-0 rounded border-gray-300 text-maroon accent-maroon focus:ring-maroon cursor-pointer"
          />
          <div className="text-xs text-slate-700 leading-relaxed">
            <label htmlFor={id} className="cursor-pointer select-none">
              I have read and agree to Visit MI&apos;s{" "}
            </label>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="font-semibold text-maroon underline underline-offset-2 hover:text-maroon-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon rounded-xs"
            >
              Terms &amp; Conditions
            </button>
            <span className="text-rose-500 ml-0.5">*</span>
            <p className="mt-1 text-[11px] text-slate-500">
              Platform terms &amp; privacy notice for visitor check-in powered by Visit MI (Iravya).
            </p>
          </div>
        </div>
        {error && (
          <p className="mt-1.5 text-[11px] font-medium text-rose-600 pl-7">
            {error}
          </p>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl bg-white max-h-[85vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="border-b px-6 py-4">
            <div className="flex items-center gap-2 text-maroon">
              <ShieldCheck className="size-5 shrink-0" />
              <DialogTitle className="text-lg font-bold text-slate-900">
                Visit MI — Visitor Terms &amp; Conditions
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-slate-500">
              Version {PLATFORM_TERMS_VERSION} · Applies to visitor check-ins processed via Visit MI (Iravya) on behalf of {hostLabel}.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 text-xs sm:text-sm text-slate-700 leading-relaxed">
            <section className="space-y-1">
              <h4 className="font-semibold text-slate-900 flex items-center gap-1.5">
                <FileText className="size-3.5 text-maroon shrink-0" />
                1. Role of Visit MI (Iravya)
              </h4>
              <p>
                Visit MI (operated by Iravya) is the visitor management software platform used by {hostLabel} to
                facilitate visitor registration, host notifications, and entry records. {hostLabel} controls what
                information is required for your visit and manages access to its premises.
              </p>
            </section>

            <section className="space-y-1">
              <h4 className="font-semibold text-slate-900">2. Purpose &amp; Data Collection (Privacy Notice)</h4>
              <p>
                Information you submit during check-in (such as your name, photo, phone number, email address,
                company, government ID details, compliance documents, laptop, or vehicle registration) is collected
                solely for identity verification, premises security, host notification, and emergency evacuation records.
                Visit MI stores this data securely on behalf of {hostLabel} and does not sell visitor data to third parties.
              </p>
            </section>

            <section className="space-y-1">
              <h4 className="font-semibold text-slate-900">3. Accuracy of Information</h4>
              <p>
                You confirm that all details and documents provided during check-in are true, accurate, and belong to
                you, and you agree not to misuse, tamper with, or submit false check-in records.
              </p>
            </section>

            <section className="space-y-1">
              <h4 className="font-semibold text-slate-900">4. Premises Safety, Security &amp; Confidentiality</h4>
              <p>
                While on the premises of {hostLabel}, you agree to follow all safety, security, and visitor pass rules,
                remain within authorized areas, and respect confidentiality by not photographing, recording, or
                disclosing confidential information without authorization.
              </p>
            </section>

            <section className="space-y-1">
              <h4 className="font-semibold text-slate-900">5. Personal Belongings &amp; Liability</h4>
              <p>
                You remain responsible for your personal belongings, electronic devices, and vehicles. Visit MI is
                responsible for platform availability and technical data security, while {hostLabel} is responsible for
                premises safety, entry decisions, and its staff&apos;s handling of visitor records.
              </p>
            </section>

            <section className="space-y-1">
              <h4 className="font-semibold text-slate-900">6. Data Retention, Rights &amp; Contact</h4>
              <p>
                Your visit record is retained in accordance with {hostLabel}&apos;s data retention policy. To request
                access, correction, or deletion of your visit record, please contact {hostLabel}&apos;s administrator
                directly. For platform-level privacy or security inquiries, contact Visit MI (Iravya) support.
              </p>
            </section>
          </div>

          <DialogFooter className="border-t px-6 py-3 bg-slate-50 flex-row justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Close
            </Button>
            <Button
              type="button"
              className="bg-maroon hover:bg-maroon-dark text-white"
              onClick={() => {
                onCheckedChange(true);
                setOpen(false);
              }}
            >
              Accept &amp; Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
