import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Bug,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Lightbulb,
  Mail,
  MessageSquareText,
  Phone,
  Star,
  User,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { Link } from "react-router-dom";
import type { PlatformFeedback, FeedbackStatus } from "@/data/saasModels";
import { getNameInitials } from "@/lib/utils/helperFunctions";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface FeedbackDetailModalProps {
  feedback: PlatformFeedback | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStatusChange: (id: string, status: FeedbackStatus) => Promise<void>;
  isUpdatingStatus?: boolean;
}

export default function FeedbackDetailModal({
  feedback,
  open,
  onOpenChange,
  onStatusChange,
  isUpdatingStatus = false,
}: FeedbackDetailModalProps) {
  if (!feedback) return null;

  const typeConfig = {
    idea: {
      label: "Idea",
      icon: Lightbulb,
      badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    },
    issue: {
      label: "Problem / Issue",
      icon: Bug,
      badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    },
    general: {
      label: "General Feedback",
      icon: MessageSquareText,
      badgeClass: "bg-slate-50 text-slate-700 border-slate-200",
    },
  }[feedback.feedback_type] || {
    label: feedback.feedback_type,
    icon: MessageSquareText,
    badgeClass: "bg-slate-50 text-slate-700 border-slate-200",
  };

  const TypeIcon = typeConfig.icon;

  const statusConfig = {
    new: {
      label: "New",
      badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
      icon: Clock,
    },
    in_review: {
      label: "In Review",
      badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
      icon: Clock,
    },
    resolved: {
      label: "Resolved",
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
      icon: CheckCircle2,
    },
  }[feedback.status] || {
    label: feedback.status,
    badgeClass: "bg-slate-50 text-slate-700 border-slate-200",
    icon: Clock,
  };

  const StatusIcon = statusConfig.icon;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[94vw] sm:max-w-4xl lg:max-w-5xl max-h-[90vh] overflow-y-auto p-6 sm:p-8">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <Badge
              variant="outline"
              className={`gap-1 px-2.5 py-0.5 text-xs font-semibold ${typeConfig.badgeClass}`}
            >
              <TypeIcon className="size-3.5" />
              {typeConfig.label}
            </Badge>

            <Badge
              variant="outline"
              className={`gap-1 px-2.5 py-0.5 text-xs font-semibold ${statusConfig.badgeClass}`}
            >
              <StatusIcon className="size-3.5" />
              {statusConfig.label}
            </Badge>

            {feedback.rating ? (
              <div className="flex items-center gap-0.5 ml-auto text-amber-500">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`size-4 ${
                      i < (feedback.rating ?? 0)
                        ? "fill-amber-400 text-amber-400"
                        : "text-slate-200"
                    }`}
                  />
                ))}
                <span className="ml-1 text-xs font-semibold text-slate-700">
                  {feedback.rating}/5
                </span>
              </div>
            ) : null}
          </div>
          <DialogTitle className="text-xl font-bold text-slate-900 leading-snug">
            {feedback.subject}
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500 flex items-center gap-1.5 pt-1">
            <Calendar className="size-3.5" />
            Submitted on{" "}
            {feedback.created_at
              ? format(parseISO(feedback.created_at), "dd MMM yyyy 'at' hh:mm a")
              : "—"}
          </DialogDescription>
        </DialogHeader>

        {/* Details message box */}
        <div className="space-y-4 py-2">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              Feedback Details
            </h4>
            <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
              {feedback.details}
            </p>
          </div>

          {/* Submitter & Organization Info Cards */}
          <div className="grid gap-3 sm:grid-cols-2">
            {/* Submitter Info */}
            <div className="rounded-xl border border-slate-200 p-3.5 bg-white">
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                <User className="size-3.5" />
                Submitted By
              </h4>
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full flex items-center justify-center uppercase text-sm font-semibold bg-gold text-white shrink-0">
                  {getNameInitials(
                    feedback.user_first_name || "",
                    feedback.user_last_name || ""
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {[feedback.user_first_name, feedback.user_last_name]
                      .filter(Boolean)
                      .join(" ") || "Unknown User"}
                  </p>
                  {feedback.user_email && (
                    <p className="text-xs text-slate-600 truncate flex items-center gap-1 mt-0.5">
                      <Mail className="size-3 text-slate-400 shrink-0" />
                      <a
                        href={`mailto:${feedback.user_email}`}
                        className="hover:underline hover:text-maroon"
                      >
                        {feedback.user_email}
                      </a>
                    </p>
                  )}
                  {feedback.user_phone && (
                    <p className="text-xs text-slate-600 truncate flex items-center gap-1 mt-0.5">
                      <Phone className="size-3 text-slate-400 shrink-0" />
                      <span>{feedback.user_phone}</span>
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Organization Info */}
            <div className="rounded-xl border border-slate-200 p-3.5 bg-white">
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                <Building2 className="size-3.5" />
                Organization
              </h4>
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full flex items-center justify-center uppercase text-sm font-semibold bg-maroon text-white shrink-0">
                  {getNameInitials(feedback.organization_name || "", "")}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {feedback.organization_name || "No Organization"}
                  </p>
                  {feedback.organization_slug && (
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      slug: {feedback.organization_slug}
                    </p>
                  )}
                  {feedback.organization_id && (
                    <Link
                      to={`/admin/organizations/${feedback.organization_id}`}
                      className="inline-flex items-center gap-1 text-xs text-maroon hover:underline font-medium mt-1"
                    >
                      View Organization
                      <ExternalLink className="size-3" />
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Change Status Section */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/50">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Update Status
              </p>
              <p className="text-xs text-slate-500">
                Mark as new, under review, or resolved.
              </p>
            </div>
            <div className="w-full sm:w-44">
              <Select
                value={feedback.status}
                onValueChange={(val) =>
                  onStatusChange(feedback.id, val as FeedbackStatus)
                }
                disabled={isUpdatingStatus}
              >
                <SelectTrigger className="w-full bg-white">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="new">New</SelectItem>
                  <SelectItem value="in_review">In Review</SelectItem>
                  <SelectItem value="resolved">Resolved</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <DialogFooter className="pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
