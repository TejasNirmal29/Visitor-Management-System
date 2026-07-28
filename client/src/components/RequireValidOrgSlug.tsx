import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import {
  useCheckSlugQuery,
  type CheckSlugOrganization,
} from "@/lib/features/visitor-check-in/visitorApi";

type RequireValidOrgSlugProps = {
  slug?: string;
  children: (org: CheckSlugOrganization) => ReactNode;
};

export default function RequireValidOrgSlug({
  slug,
  children,
}: RequireValidOrgSlugProps) {
  const trimmedSlug = slug?.trim() ?? "";
  const { data, isLoading, isError, isFetching } = useCheckSlugQuery(
    trimmedSlug,
    { skip: !trimmedSlug },
  );

  if (!trimmedSlug) {
    return <Navigate to="/404" replace />;
  }

  if (isLoading || isFetching) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="h-8 w-8 animate-spin text-maroon" />
      </div>
    );
  }

  if (isError || !data?.exists || !data.organization) {
    return <Navigate to="/404" replace />;
  }

  return <>{children(data.organization)}</>;
}
