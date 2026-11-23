import { Link, useNavigate, useParams } from "react-router-dom";
import AdminSubHeader from "@/components/AdminSubHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  useGetOrganizationByIdQuery,
  useUpdateOrganizationMutation,
} from "@/lib/features/platform/platformApi";
import UsageMeter from "@/components/saas/UsageMeter";
import QuotaViolationBanner from "@/components/saas/QuotaViolationBanner";
import DeactivateOrgModal from "@/components/saas/DeactivateOrgModal";
import OrgPublicLinks from "@/components/saas/OrgPublicLinks";
import { notify } from "@/lib/utils/toasts";

export default function OrganizationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [updateOrganization] = useUpdateOrganizationMutation();

  const {
    data: org,
    isLoading,
    isError,
  } = useGetOrganizationByIdQuery(id!, { skip: !id });

  const handleToggleActive = async () => {
    if (!org) return;
    await updateOrganization({
      id: org.id,
      body: { is_active: !org.is_active },
    }).unwrap();
    notify.success(org.is_active ? "Organization deactivated successfully." : "Organization activated successfully.");
  };

  if (isLoading) {
    return (
      <section>
        <AdminSubHeader
          showBack
          to="/admin/organizations"
          heading="Organization"
          subh="Loading…"
        />
        <p className="p-6 text-center text-muted-foreground">Loading…</p>
      </section>
    );
  }

  if (isError || !org) {
    return (
      <section>
        <AdminSubHeader
          showBack
          to="/admin/organizations"
          heading="Organization"
          subh="Not found"
        />
        <p className="p-6 text-center text-muted-foreground">
          Organization not found.{" "}
          <Link to="/admin/organizations" className="text-maroon underline">
            Back to list
          </Link>
        </p>
      </section>
    );
  }

  const usersUsed = org.usage?.users.used ?? org.total_users ?? 0;
  const usersLimit = org.usage?.users.limit ?? org.no_of_users ?? null;
  const branchesUsed = org.usage?.branches.used ?? org.total_branches ?? 0;
  const branchesLimit = org.usage?.branches.limit ?? org.no_of_branches ?? null;
  const adminsUsed = org.usage?.admins.used ?? org.total_admins ?? 0;
  const adminsLimit = org.usage?.admins.limit ?? org.no_of_admins ?? null;
  const visitorsUsed = org.usage?.visitors.used ?? org.total_visitors ?? 0;
  const visitorsLimit = org.usage?.visitors.limit ?? org.no_of_visitors ?? null;

  const rawStorageBytes = Number(org.usage?.storage.used ?? org.storage_used ?? 0);
  const storageLimitGb = org.usage?.storage.limit ?? org.storage_gb ?? null;
  const storageUsedGb =
    rawStorageBytes > 0
      ? Math.round((rawStorageBytes / (1024 * 1024 * 1024)) * 100) / 100
      : 0;

  const contactPerson = org.contact_person as
    | string
    | { first_name?: string; last_name?: string; email?: string }
    | null;
  const contact =
    org.email ||
    (typeof contactPerson === "string"
      ? contactPerson
      : [contactPerson?.first_name, contactPerson?.last_name]
          .filter(Boolean)
          .join(" ") ||
        contactPerson?.email) ||
    "—";
  const location = [org.city, org.state, org.country, org.pincode]
    .filter(Boolean)
    .join(", ");

  const admin = org.primary_admin;
  const adminName =
    [admin?.first_name, admin?.last_name].filter(Boolean).join(" ") || "—";


  return (
    <section>
      <AdminSubHeader
        showBack
        to="/admin/organizations"
        heading={org.name}
        subh={`${contact} · ${org.city}, ${org.state}`}
      />

      <div className="px-4 lg:px-10 py-6 max-w-4xl mx-auto space-y-5">
        <div className="bg-white border rounded-2xl p-4 lg:p-5 flex flex-wrap items-center gap-2 justify-between">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge
              variant="outline"
              className={
                org.is_active
                  ? "bg-green-50 text-green-700 border-green-200"
                  : "bg-red-50 text-red-700 border-red-200"
              }
            >
              {org.is_active ? "Active" : "Suspended"}
            </Badge>
            <Badge
              variant="outline"
              className="bg-rose-50 text-rose-700 border-rose-200"
            >
              {org.plan_name || "—"}
            </Badge>
            <span className="text-xs text-muted-foreground">
              slug- /{org.slug}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to={`/admin/organizations/${org.id}/edit`}>Edit</Link>
            </Button>
            <DeactivateOrgModal
              orgName={org.name}
              isActive={org.is_active}
              labeled
              onConfirm={handleToggleActive}
            />
          </div>
        </div>

        <div className="bg-white border rounded-2xl p-4 lg:p-5 grid sm:grid-cols-2 gap-3 text-sm">
          <Info label="Company Phone" value={org.phone || "—"} />
          <Info label="Company Email" value={org.email || "—"} />
          <Info label="GSTIN" value={org.gstin || "—"} />
          <Info label="Address" value={org.address || "—"} />
          <Info label="Location" value={location || "—"} />
        </div>

        <div className="bg-white border rounded-2xl p-4 lg:p-5 space-y-3">
          <h3 className="font-semibold text-gray-800">Primary Admin</h3>
          <div className="grid sm:grid-cols-2 gap-3 text-sm">
            <Info label="Name" value={adminName} />
            <Info label="Email" value={admin?.email || "—"} />
            <Info label="Phone" value={admin?.phone || "—"} />
          </div>
        </div>

        <OrgPublicLinks
          links={org.links ?? []}
          slug={org.slug}
          organizationName={org.name}
        />

        <QuotaViolationBanner
          org={org}
          onUpgradeClick={() => navigate(`/admin/organizations/${id}/edit`)}
        />

        <div className="bg-white border rounded-2xl p-4 lg:p-5 space-y-3">
          <h3 className="font-semibold text-gray-800">Usage</h3>
          <UsageMeter label="Users" used={usersUsed} limit={usersLimit} />
          <UsageMeter label="Active branches" used={branchesUsed} limit={branchesLimit} />
          <UsageMeter label="Admins" used={adminsUsed} limit={adminsLimit} />
          <UsageMeter
            label="Visitors this calendar month"
            used={visitorsUsed}
            limit={visitorsLimit}
          />
          <UsageMeter
            label="Storage"
            used={storageUsedGb}
            limit={storageLimitGb}
            unit=" GB"
          />
        </div>

        <Button
          variant="outline"
          onClick={() => navigate("/admin/organizations")}
        >
          Back to organizations
        </Button>
      </div>
    </section>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="font-medium text-gray-800">{value}</p>
    </div>
  );
}
