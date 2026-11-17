import { useEffect, useMemo, useState } from "react";
import AdminSubHeader from "@/components/AdminSubHeader";
import FeedbackFilters from "@/components/saas/FeedbackFilters";
import FeedbackTable from "@/components/saas/FeedbackTable";
import FeedbackDetailModal from "@/components/saas/feedback-table/FeedbackDetailModal";
import {
  useGetFeedbackPaginatedQuery,
  useUpdateFeedbackStatusMutation,
} from "@/lib/features/platform/platformApi";
import type { PlatformFeedback, FeedbackStatus } from "@/data/saasModels";
import { notify as toast } from "@/lib/utils/toasts";

type ColumnFilter = {
  id: string;
  value: string;
};
type ColumnFilterUpdater =
  | ColumnFilter[]
  | ((current: ColumnFilter[]) => ColumnFilter[]);

const LIMIT = 10;

export default function FeedbackPage() {
  const [updateFeedbackStatus, { isLoading: isUpdatingStatus }] =
    useUpdateFeedbackStatusMutation();

  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [columnFilters, setColumnFilters] = useState<ColumnFilter[]>([]);
  const [selectedFeedback, setSelectedFeedback] = useState<PlatformFeedback | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  // Debounce search input
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 400);
    return () => clearTimeout(handler);
  }, [searchInput]);

  const handleColumnFiltersChange = (updater: ColumnFilterUpdater) => {
    setColumnFilters((current) =>
      typeof updater === "function" ? updater(current) : updater
    );
    setPage(1);
  };

  const typeFilter = useMemo(
    () => columnFilters.find((f) => f.id === "feedback_type")?.value || "",
    [columnFilters]
  );

  const statusFilter = useMemo(
    () => columnFilters.find((f) => f.id === "status")?.value || "",
    [columnFilters]
  );

  const ratingFilter = useMemo(
    () => columnFilters.find((f) => f.id === "rating")?.value || "",
    [columnFilters]
  );

  const parsedRating =
    ratingFilter && ratingFilter !== "all" ? Number(ratingFilter) : null;

  const handleClear = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setColumnFilters([]);
    setPage(1);
  };

  const { data, isLoading, isFetching } = useGetFeedbackPaginatedQuery({
    page,
    limit: LIMIT,
    search: debouncedSearch.trim(),
    feedback_type: typeFilter && typeFilter !== "all" ? typeFilter : null,
    status: statusFilter && statusFilter !== "all" ? statusFilter : null,
    rating: parsedRating,
  });

  const feedbackList = data?.feedback ?? [];
  const totalPages = Math.max(1, data?.pagination.total_pages ?? 1);
  const totalCount = data?.pagination.total ?? 0;
  const currentPage = Math.min(page, totalPages);

  const handlePrevious = () => setPage((prev) => Math.max(prev - 1, 1));
  const handleNext = () =>
    setPage((prev) => (prev < totalPages ? prev + 1 : prev));

  const handleViewDetails = (item: PlatformFeedback) => {
    setSelectedFeedback(item);
    setIsDetailOpen(true);
  };

  const handleStatusChange = async (id: string, status: FeedbackStatus) => {
    try {
      await updateFeedbackStatus({ id, status }).unwrap();
      toast.success(`Feedback status marked as "${status.replace("_", " ")}".`);

      // Update selected modal item if open
      if (selectedFeedback && selectedFeedback.id === id) {
        setSelectedFeedback((prev) => (prev ? { ...prev, status } : null));
      }
    } catch (error) {
      const message = (error as { data?: { message?: string } })?.data?.message;
      toast.error(message || "Could not update status. Please try again.");
    }
  };

  return (
    <section className="mb-10">
      <AdminSubHeader
        showBack
        to="/admin"
        heading="Feedback & Reviews"
        subh="Review ideas, reported issues, and feedback submitted across all organizations"
      />

      <FeedbackFilters
        searchInput={searchInput}
        setSearchInput={setSearchInput}
        handleClear={handleClear}
        totalSubmissions={totalCount}
      />

      <FeedbackTable
        feedback={feedbackList}
        setPage={setPage}
        columnFilters={columnFilters}
        setColumnFilters={handleColumnFiltersChange}
        totalPages={totalPages}
        page={currentPage}
        onPrevious={handlePrevious}
        onNext={handleNext}
        isFetching={isLoading || isFetching}
        onViewDetails={handleViewDetails}
        onStatusChange={handleStatusChange}
      />

      <FeedbackDetailModal
        feedback={selectedFeedback}
        open={isDetailOpen}
        onOpenChange={setIsDetailOpen}
        onStatusChange={handleStatusChange}
        isUpdatingStatus={isUpdatingStatus}
      />
    </section>
  );
}
