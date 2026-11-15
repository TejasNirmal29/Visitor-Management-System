import { useMemo, useState } from "react";
import { ChevronDown, CircleHelp, MessageCircleQuestion, Search } from "lucide-react";
import { Input } from "@/components/ui/input";

const faqItems = [
  {
    category: "Getting started",
    question: "How do I sign in to Visit MI?",
    answer: "Open your organization’s Visit MI sign-in page and enter the email address and password associated with your account. If you’ve forgotten your password, use the Forgot password link to request a reset link.",
  },
  {
    category: "Getting started",
    question: "Why can’t I see a page or action in Visit MI?",
    answer: "The pages and actions available depend on your account role, branch access, and your organization’s plan. If you think you should have access, ask your organization admin to review your role and branch assignment.",
  },
  {
    category: "Visitors",
    question: "How do I check in a visitor?",
    answer: "Open Check In, choose the appropriate visitor type, and enter the requested details. Review the visitor and host information, complete any verification shown, then submit the check-in. If a branch or gate is requested, choose the location where the visit is taking place.",
  },
  {
    category: "Visitors",
    question: "Can I find a visitor who has checked in before?",
    answer: "Yes. Choose the returning visitor flow in Check In and search for the visitor using the information requested on screen. Confirm that the profile matches the person before continuing.",
  },
  {
    category: "Appointments",
    question: "Does creating an appointment check in the visitor?",
    answer: "No. An appointment records a planned visit. The visitor still needs to be checked in when they arrive.",
  },
  {
    category: "Teams & branches",
    question: "How do I add a team member?",
    answer: "Open Team and choose the option to add a team member. Select the appropriate account type and role, enter the required details, and assign a branch if your organization uses branches. An organization admin can help if you don’t have permission to manage team members.",
  },
  {
    category: "Teams & branches",
    question: "What is the difference between a branch and a gate?",
    answer: "A branch represents an organization location. Gates are check-in points within a branch. When prompted, choose the branch and gate that match the visitor’s arrival location.",
  },
  {
    category: "Account & security",
    question: "How do I reset my password?",
    answer: "On the sign-in page, choose Forgot password and enter the email address on your account. Use the password reset link sent to your inbox before it expires, then choose and confirm your new password.",
  },
  {
    category: "Account & security",
    question: "How do I update my profile details?",
    answer: "Open Settings and select Profile to review or update the account details available to you. Some organization or team information may need to be changed by an organization admin.",
  },
] as const;

const categories = ["All questions", ...new Set(faqItems.map((item) => item.category))];

export default function FaqPage() {
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>(categories[0]);
  const visibleFaqs = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return faqItems.filter((item) => {
      const inCategory = activeCategory === "All questions" || item.category === activeCategory;
      const matchesSearch = !query || `${item.question} ${item.answer} ${item.category}`.toLocaleLowerCase().includes(query);
      return inCategory && matchesSearch;
    });
  }, [activeCategory, search]);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-maroon/10 bg-maroon/5 px-3 py-1 text-xs font-semibold text-maroon">
          <CircleHelp className="size-3.5" aria-hidden="true" />
          Help &amp; support
        </div>
        <h1 className="font-heading text-2xl font-semibold text-slate-900 sm:text-3xl">Frequently Asked Questions</h1>
        <p className="max-w-2xl text-sm leading-6 text-slate-600">Browse answers to common questions about using Visit MI.</p>
      </header>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" aria-labelledby="faq-title">
        <div className="border-b border-slate-100 bg-gradient-to-r from-maroon/[0.06] via-white to-white px-5 py-5 sm:px-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-maroon text-white shadow-sm">
                <MessageCircleQuestion className="size-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="faq-title" className="text-base font-semibold text-slate-900">Visit MI FAQs</h2>
                <p className="mt-1 text-sm text-slate-600">Answers for common tasks and account questions.</p>
              </div>
            </div>
            <label className="relative block w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search FAQs"
                aria-label="Search frequently asked questions"
                className="h-10 rounded-lg border-slate-200 bg-white pl-9 focus-visible:border-maroon focus-visible:ring-maroon/20"
              />
            </label>
          </div>
        </div>

        <div className="space-y-5 p-5 sm:p-7">
          <div className="flex flex-wrap gap-2" aria-label="FAQ categories">
            {categories.map((category) => {
              const selected = activeCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setActiveCategory(category)}
                  aria-pressed={selected}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon/30 ${selected ? "border-maroon bg-maroon text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"}`}
                >
                  {category}
                </button>
              );
            })}
          </div>

          {visibleFaqs.length > 0 ? (
            <div className="space-y-3">
              {visibleFaqs.map((item) => (
                <details key={item.question} className="group rounded-xl border border-slate-200 bg-white open:border-maroon/20 open:bg-maroon/[0.015]">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-5 text-left marker:hidden group-open:pt-4 group-open:pb-2 [&::-webkit-details-marker]:hidden">
                    <span className="flex items-start gap-3">
                      <CircleHelp className="mt-0.5 size-4 shrink-0 text-maroon" aria-hidden="true" />
                      <span>
                        <span className="block text-sm font-semibold text-slate-900">{item.question}</span>
                      </span>
                    </span>
                    <ChevronDown className="size-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <div className="border-t border-slate-100 px-4 py-4 pl-11 text-sm leading-6 text-slate-600">
                    {item.answer}
                  </div>
                </details>
              ))}
            </div>
          ) : (
            <div className="flex min-h-44 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-8 text-center">
              <CircleHelp className="size-7 text-slate-400" aria-hidden="true" />
              <h3 className="mt-3 text-sm font-semibold text-slate-900">No matching questions</h3>
              <p className="mt-1 text-sm text-slate-600">Try another search or choose a different topic.</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
