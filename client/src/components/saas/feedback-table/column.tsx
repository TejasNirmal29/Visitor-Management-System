import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ColumnFilterMenu } from "@/components/ui/column-filter-menu";
import { Bug, Eye, Lightbulb, MessageSquareText, Star } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Link } from "react-router-dom";
import type { PlatformFeedback } from "@/data/saasModels";
import { getNameInitials } from "@/lib/utils/helperFunctions";
import type { ColumnDef } from "@tanstack/react-table";

export const feedbackColumns: ColumnDef<PlatformFeedback>[] = [
  {
    accessorKey: "organization_name",
    header: "Organization",
    cell: ({ row }) => {
      const fb = row.original;
      return (
        <div className="flex items-center gap-2.5 max-w-[200px]">
          <div className="w-8 h-8 rounded-full flex items-center justify-center uppercase text-xs font-semibold bg-maroon text-white shrink-0">
            {getNameInitials(fb.organization_name || "—", "")}
          </div>
          <div className="min-w-0">
            {fb.organization_id ? (
              <Link
                to={`/admin/organizations/${fb.organization_id}`}
                className="font-medium text-sm text-slate-900 hover:text-maroon hover:underline truncate block"
                title={fb.organization_name || "Organization"}
              >
                {fb.organization_name || "No Organization"}
              </Link>
            ) : (
              <p
                className="font-medium text-sm text-slate-900 truncate"
                title={fb.organization_name || "No Organization"}
              >
                {fb.organization_name || "No Organization"}
              </p>
            )}
            {fb.organization_slug && (
              <p className="text-xs text-slate-400 truncate">
                {fb.organization_slug}
              </p>
            )}
          </div>
        </div>
      );
    },
  },
  {
    accessorKey: "user_name",
    header: "Submitted By",
    cell: ({ row }) => {
      const fb = row.original;
      const fullName =
        [fb.user_first_name, fb.user_last_name].filter(Boolean).join(" ") ||
        "Unknown User";
      return (
        <div className="flex items-center gap-2.5 max-w-[200px]">
          <div className="w-8 h-8 rounded-full flex items-center justify-center uppercase text-xs font-semibold bg-gold text-white shrink-0">
            {getNameInitials(fb.user_first_name || "", fb.user_last_name || "")}
          </div>
          <div className="min-w-0">
            <p className="font-medium text-sm text-slate-900 truncate" title={fullName}>
              {fullName}
            </p>
            <p className="text-xs text-slate-400 truncate" title={fb.user_email || ""}>
              {fb.user_email || fb.user_phone || "—"}
            </p>
          </div>
        </div>
      );
    },
  },
  {
    accessorKey: "feedback_type",
    header: ({ column }) => {
      const current = (column.getFilterValue() as string) || "all";
      return (
        <ColumnFilterMenu
          label="Type"
          value={current}
          options={[
            { value: "all", label: "All types" },
            { value: "idea", label: "Idea" },
            { value: "issue", label: "Problem / Issue" },
            { value: "general", label: "General feedback" },
          ]}
          onValueChange={(value) =>
            column.setFilterValue(value === "all" ? undefined : value)
          }
          contentClassName="w-48"
        />
      );
    },
    cell: ({ row }) => {
      const type = row.original.feedback_type;
      if (type === "idea") {
        return (
          <Badge
            variant="outline"
            className="gap-1 bg-blue-50 text-blue-700 border-blue-200 text-xs font-medium"
          >
            <Lightbulb className="size-3" />
            Idea
          </Badge>
        );
      }
      if (type === "issue") {
        return (
          <Badge
            variant="outline"
            className="gap-1 bg-rose-50 text-rose-700 border-rose-200 text-xs font-medium"
          >
            <Bug className="size-3" />
            Problem
          </Badge>
        );
      }
      return (
        <Badge
          variant="outline"
          className="gap-1 bg-slate-50 text-slate-700 border-slate-200 text-xs font-medium"
        >
          <MessageSquareText className="size-3" />
          General
        </Badge>
      );
    },
  },
  {
    accessorKey: "rating",
    header: ({ column }) => {
      const current = (column.getFilterValue() as string) || "all";
      return (
        <ColumnFilterMenu
          label="Rating"
          value={current}
          options={[
            { value: "all", label: "All ratings" },
            { value: "5", label: "⭐⭐⭐⭐⭐ 5 Stars" },
            { value: "4", label: "⭐⭐⭐⭐ 4 Stars" },
            { value: "3", label: "⭐⭐⭐ 3 Stars" },
            { value: "2", label: "⭐⭐ 2 Stars" },
            { value: "1", label: "⭐ 1 Star" },
          ]}
          onValueChange={(value) =>
            column.setFilterValue(value === "all" ? undefined : value)
          }
          contentClassName="w-44"
        />
      );
    },
    cell: ({ row }) => {
      const rating = row.original.rating;
      if (!rating) return <span className="text-xs text-slate-400">—</span>;
      return (
        <div className="flex items-center gap-0.5 text-amber-500" title={`${rating}/5 stars`}>
          {Array.from({ length: 5 }).map((_, i) => (
            <Star
              key={i}
              className={`size-3.5 ${
                i < rating ? "fill-amber-400 text-amber-400" : "text-slate-200"
              }`}
            />
          ))}
        </div>
      );
    },
  },
  {
    accessorKey: "subject",
    header: "Subject & Message",
    cell: ({ row }) => {
      const fb = row.original;
      return (
        <div className="max-w-[280px]">
          <p className="font-semibold text-sm text-slate-900 truncate" title={fb.subject}>
            {fb.subject}
          </p>
          <p
            className="text-xs text-slate-500 line-clamp-1 mt-0.5"
            title={fb.details}
          >
            {fb.details}
          </p>
        </div>
      );
    },
  },
  {
    accessorKey: "status",
    header: ({ column }) => {
      const current = (column.getFilterValue() as string) || "all";
      return (
        <ColumnFilterMenu
          label="Status"
          value={current}
          options={[
            { value: "all", label: "All statuses" },
            { value: "new", label: "New" },
            { value: "in_review", label: "In Review" },
            { value: "resolved", label: "Resolved" },
          ]}
          onValueChange={(value) =>
            column.setFilterValue(value === "all" ? undefined : value)
          }
          contentClassName="w-40"
        />
      );
    },
    cell: ({ row }) => {
      const fb = row.original;
      const status = fb.status;

      const badgeStyles = {
        new: "bg-amber-50 text-amber-700 border-amber-200",
        in_review: "bg-indigo-50 text-indigo-700 border-indigo-200",
        resolved: "bg-emerald-50 text-emerald-700 border-emerald-200",
      }[status] || "bg-slate-50 text-slate-700 border-slate-200";

      const labels = {
        new: "New",
        in_review: "In Review",
        resolved: "Resolved",
      }[status] || status;

      return (
        <Badge variant="outline" className={`border text-xs font-medium ${badgeStyles}`}>
          {labels}
        </Badge>
      );
    },
  },
  {
    accessorKey: "created_at",
    header: "Date",
    cell: ({ row }) => {
      const d = row.original.created_at;
      if (!d) return <span className="text-xs text-slate-400">—</span>;
      return (
        <div className="whitespace-nowrap">
          <p className="text-xs font-medium text-slate-700">
            {format(parseISO(d), "dd MMM yyyy")}
          </p>
          <p className="text-[11px] text-slate-400">
            {format(parseISO(d), "hh:mm a")}
          </p>
        </div>
      );
    },
  },
  {
    id: "actions",
    header: "Action",
    cell: ({ row, table }) => {
      const fb = row.original;
      const meta = table.options.meta as any;
      return (
        <Button
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 px-2.5 text-xs font-medium border-slate-200 hover:border-maroon hover:text-maroon"
          onClick={() => meta?.onViewDetails?.(fb)}
        >
          <Eye className="size-3.5" />
          View
        </Button>
      );
    },
  },
];
