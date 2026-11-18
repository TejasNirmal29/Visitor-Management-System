import { useSelector } from "react-redux";
import { Loader2 } from "lucide-react";
import { selectUser } from "@/lib/features/auth/authSlice";
import { useGetMyOrganizationQuery } from "@/lib/features/platform/platformApi";
import CheckInMandateSettings from "@/components/saas/CheckInMandateSettings";

export default function CheckInRulesPage() {
  const user = useSelector(selectUser);
  const organizationId = user?.organization_id ?? "";

  const {
    data: org,
    isLoading,
    isError,
  } = useGetMyOrganizationQuery(undefined, {
    skip: !organizationId,
  });

  if (!organizationId) {
    return (
      <p className="text-sm text-muted-foreground">
        No organization is linked to this account.
      </p>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground py-6">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading organization rules…
      </div>
    );
  }

  if (isError || !org) {
    return (
      <p className="text-sm text-muted-foreground">
        Organization check-in rules are unavailable.
      </p>
    );
  }

  return (
    <div className="bg-muted/30 rounded-xl max-w-5xl space-y-6">
      <div>
        <p className="text-lg text-muted-foreground mt-1">
          Control required and optional fields across visitor check-in kiosks and reception desks.
        </p>
      </div>

      <CheckInMandateSettings organization={org} />
    </div>
  );
}
