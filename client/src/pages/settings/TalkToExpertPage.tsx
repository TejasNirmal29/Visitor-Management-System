import { ArrowUpRight, Headset, Mail, Phone } from "lucide-react";

const supportPhone = "+91 9326730094";
const supportEmail = "bhakti.mane@raccainfotech.com";
// const supportPhone = "+91 - 9373900080/81";
// const supportEmail = "louisejohn322@gmail.com";

export default function TalkToExpertPage() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-maroon/10 bg-maroon/5 px-3 py-1 text-xs font-semibold text-maroon">
          <Headset className="size-3.5" aria-hidden="true" />
          Help &amp; support
        </div>
        <h1 className="font-heading text-2xl font-semibold text-slate-900 sm:text-3xl">Talk to an Expert</h1>
        <p className="max-w-2xl text-sm leading-6 text-slate-600">
          Contact the Racca Infotech support team for help with Visit MI.
        </p>
      </header>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-labelledby="contact-support-title">
        <div className="border-b border-slate-100 bg-gradient-to-r from-maroon/[0.06] via-white to-white px-5 py-5 sm:px-7">
          <div className="flex items-start gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-maroon text-white shadow-sm">
              <Headset className="size-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="contact-support-title" className="text-base font-semibold text-slate-900">Contact support</h2>
              <p className="mt-1 text-sm text-slate-600">Choose phone or email and our team will help you.</p>
            </div>
          </div>
        </div>

        <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-7">
          <article className="flex flex-col rounded-xl border border-slate-200 p-5">
            <div className="flex size-10 items-center justify-center rounded-lg bg-maroon/10 text-maroon">
              <Phone className="size-5" aria-hidden="true" />
            </div>
            <h3 className="mt-4 text-sm font-semibold text-slate-900">Phone support</h3>
            <a href="tel:+919326730094" className="mt-1 text-lg font-semibold text-slate-800 hover:text-maroon focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon/30">
              {supportPhone}
            </a>
            <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">Call the support team to discuss your Visit MI question.</p>
            <a
              href="tel:+919326730094"
              className="mt-5 inline-flex min-h-10 w-fit items-center justify-center gap-2 rounded-lg bg-maroon px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-maroon/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon/40 focus-visible:ring-offset-2"
            >
              <Phone className="size-4" aria-hidden="true" />
              Call support
            </a>
          </article>

          <article className="flex flex-col rounded-xl border border-slate-200 p-5">
            <div className="flex size-10 items-center justify-center rounded-lg bg-maroon/10 text-maroon">
              <Mail className="size-5" aria-hidden="true" />
            </div>
            <h3 className="mt-4 text-sm font-semibold text-slate-900">Email support</h3>
            <a href={`mailto:${supportEmail}?subject=Visit%20MI%20Support`} className="mt-1 break-all text-lg font-semibold text-slate-800 hover:text-maroon focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon/30">
              {supportEmail}
            </a>
            <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">Send a message with details about what you need help with.</p>
            <a
              href={`mailto:${supportEmail}?subject=Visit%20MI%20Support`}
              className="mt-5 inline-flex min-h-10 w-fit items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon/30"
            >
              <Mail className="size-4" aria-hidden="true" />
              Email support
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </a>
          </article>
        </div>
      </section>
    </div>
  );
}
