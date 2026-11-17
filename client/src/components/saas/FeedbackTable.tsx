import { useMemo } from "react";
import { feedbackColumns } from "./feedback-table/column";
import { FeedbackDataTable } from "./feedback-table/data-table";
import type { PlatformFeedback, FeedbackStatus } from "@/data/saasModels";

interface FeedbackTableProps {
  feedback: PlatformFeedback[];
  setPage: (p: number) => void;
  columnFilters: any[];
  setColumnFilters: (f: any) => void;
  totalPages: number;
  page: number;
  onPrevious: () => void;
  onNext: () => void;
  isFetching?: boolean;
  onViewDetails: (item: PlatformFeedback) => void;
  onStatusChange: (id: string, status: FeedbackStatus) => Promise<void>;
}

export default function FeedbackTable({
  feedback,
  setPage,
  columnFilters,
  setColumnFilters,
  totalPages,
  page,
  onPrevious,
  onNext,
  isFetching,
  onViewDetails,
  onStatusChange,
}: FeedbackTableProps) {
  const meta = useMemo(
    () => ({ onViewDetails, onStatusChange }),
    [onViewDetails, onStatusChange]
  );

  return (
    <section className="mt-6 px-4 lg:px-10">
      <div className="overflow-x-auto">
        <FeedbackDataTable
          columns={feedbackColumns}
          data={feedback}
          meta={meta}
          setPage={setPage}
          columnFilters={columnFilters}
          setColumnFilters={setColumnFilters}
          totalPages={totalPages}
          page={page}
          onPrevious={onPrevious}
          onNext={onNext}
          isFetching={isFetching}
        />
      </div>
    </section>
  );
}
