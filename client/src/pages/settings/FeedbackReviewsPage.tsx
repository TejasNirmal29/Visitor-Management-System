import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useSelector } from "react-redux";
import { selectUser } from "@/lib/features/auth/authSlice";
import {
  Bug,
  Check,
  ChevronRight,
  CircleHelp,
  Lightbulb,
  Loader2,
  MessageSquareText,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSubmitFeedbackMutation, type FeedbackType } from "@/lib/features/feedback/feedbackApi";
import { notify as toast } from "@/lib/utils/toasts";

const feedbackTypes = [
  { label: "Share an idea", value: "idea", icon: Lightbulb },
  { label: "Report a problem", value: "issue", icon: Bug },
  { label: "General feedback", value: "general", icon: MessageSquareText },
] as const;

export default function FeedbackReviewsPage() {
  const user = useSelector(selectUser);
  const helpPath = user?.role === "user" ? "/user/help" : "/org/help";
  const [feedbackType, setFeedbackType] = useState<FeedbackType>("idea");
  const [rating, setRating] = useState(0);
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState("");
  const [submitFeedback, { isLoading: isSubmitting }] = useSubmitFeedbackMutation();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await submitFeedback({
        feedback_type: feedbackType,
        rating: rating || null,
        subject: subject.trim(),
        details: details.trim(),
      }).unwrap();
      setFeedbackType("idea");
      setRating(0);
      setSubject("");
      setDetails("");
      toast.success("Thanks for sharing your feedback.");
    } catch (error) {
      const message = (error as { data?: { message?: string } })?.data?.message;
      toast.error(message || "We couldn’t submit your feedback. Please try again.");
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-maroon/10 bg-maroon/5 px-3 py-1 text-xs font-semibold text-maroon">
          <Sparkles className="size-3.5" aria-hidden="true" />
          We’re listening
        </div>
        <h1 className="font-heading text-2xl font-semibold text-slate-900 sm:text-3xl">Feedback &amp; Reviews</h1>
        <p className="max-w-2xl text-sm leading-6 text-slate-600">
          Tell us what is working well or how we can make Iravya better for your team.
        </p>
      </header>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(17rem,0.8fr)]">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 bg-gradient-to-r from-maroon/[0.06] via-white to-white px-5 py-5 sm:px-7">
            <div className="flex items-start gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-maroon text-white shadow-sm">
                <MessageSquareText className="size-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Share your feedback</h2>
                <p className="mt-1 text-sm text-slate-600">A little detail helps us understand what matters to you.</p>
              </div>
            </div>
          </div>

          <form className="space-y-6 p-5 sm:p-7" onSubmit={handleSubmit}>
            <fieldset className="space-y-3">
              <legend className="text-sm font-semibold text-slate-800">What would you like to share?</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {feedbackTypes.map(({ label, value, icon: Icon }) => {
                  const selected = feedbackType === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setFeedbackType(value)}
                      aria-pressed={selected}
                      className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-maroon/30 ${selected ? "border-maroon bg-maroon/[0.05] text-maroon" : "border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50"}`}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                      {selected && <Check className="ml-auto size-4 shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold text-slate-800">How would you rate your experience? <span className="font-normal text-slate-500">(optional)</span></legend>
              <div className="flex items-center gap-1" role="radiogroup" aria-label="Rate your experience">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={rating === value}
                    aria-label={`${value} ${value === 1 ? "star" : "stars"}`}
                    onClick={() => setRating(value)}
                    className="rounded-md p-1 text-amber-500 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                  >
                    <Star className={`size-6 ${rating >= value ? "fill-amber-400" : "fill-transparent text-slate-300"}`} aria-hidden="true" />
                  </button>
                ))}
                <span className="ml-2 text-xs text-slate-500">{rating ? `${rating} out of 5` : "Select a rating"}</span>
              </div>
            </fieldset>

            <div className="space-y-2">
              <Label htmlFor="feedback-subject" className="text-sm font-semibold text-slate-800">Subject</Label>
              <Input
                id="feedback-subject"
                name="subject"
                placeholder="A short summary"
                className="h-11 rounded-xl border-slate-200 bg-white"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                minLength={3}
                maxLength={160}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="feedback-details" className="text-sm font-semibold text-slate-800">Your feedback</Label>
              <Textarea
                id="feedback-details"
                name="details"
                placeholder="Share what happened, what you expected, or what would make your experience better…"
                className="min-h-36 resize-y rounded-xl border-slate-200 bg-white"
                value={details}
                onChange={(event) => setDetails(event.target.value)}
                minLength={10}
                maxLength={5000}
                required
              />
              <p className="text-xs text-slate-500">Please avoid including passwords or other sensitive information.</p>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-center gap-2 text-xs text-slate-500">
                <ShieldCheck className="size-4 text-emerald-700" aria-hidden="true" />
                Your feedback is used to improve Iravya.
              </p>
              <Button type="submit" className="bg-maroon text-white hover:bg-maroon-dark" disabled={isSubmitting}>
                {isSubmitting
                  ? <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                  : <Send className="mr-2 size-4" aria-hidden="true" />}
                {isSubmitting ? "Submitting…" : "Submit feedback"}
              </Button>
            </div>
          </form>
        </section>

        <aside className="space-y-4">
          <section className="rounded-2xl bg-gradient-to-br from-[#701a40] to-[#4b102c] p-5 text-white shadow-sm sm:p-6">
            <div className="mb-5 flex size-11 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
              <Sparkles className="size-5" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-semibold">Your feedback moves us forward</h2>
            <p className="mt-2 text-sm leading-6 text-white/75">
              Your ideas and comments help us make visitor management simpler for every team.
            </p>
            <div className="mt-5 space-y-3">
              {[
                "Tell us which page or feature you used.",
                "For a problem, include the steps that led to it.",
                "Share what outcome you expected.",
              ].map((item) => (
                <div key={item} className="flex items-start gap-2.5 text-sm text-white/90">
                  <Check className="mt-0.5 size-4 shrink-0 text-rose-200" aria-hidden="true" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-maroon/10 text-maroon">
                <CircleHelp className="size-4" aria-hidden="true" />
              </div>
              <div className="flex-1">
                <h2 className="text-sm font-semibold text-slate-900">Need help right now?</h2>
                <p className="mt-1 text-sm leading-5 text-slate-600">
                  For account, access, or visitor management questions, explore our help guides or speak with an expert.
                </p>
                <div className="mt-3.5 flex flex-col gap-2">
                  <Link
                    to={helpPath}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-maroon hover:underline"
                  >
                    <span>Explore Help &amp; Guidelines</span>
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </Link>
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
                    <Link
                      to="?section=faq"
                      className="text-slate-600 hover:text-maroon hover:underline font-medium"
                    >
                      FAQs
                    </Link>
                    <span className="text-slate-300">•</span>
                    <Link
                      to="?section=expert"
                      className="text-slate-600 hover:text-maroon hover:underline font-medium"
                    >
                      Talk to an Expert
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
