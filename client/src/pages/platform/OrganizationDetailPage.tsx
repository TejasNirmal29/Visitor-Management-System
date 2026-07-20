import { Link, useNavigate, useParams } from "react-router-dom";
import AdminSubHeader from "@/components/AdminSubHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useDemoSaaS, useOrgLimits } from "@/lib/demoSaaSContext";
import { useUpdateOrganizationMutation } from "@/lib/features/platform/platformApi";
import UsageMeter from "@/components/saas/UsageMeter";
import DeactivateOrgModal from "@/components/saas/DeactivateOrgModal";
import OrgPublicLinks from "@/components/saas/OrgPublicLinks";
import { toast } from "sonner";

export default function OrganizationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { getOrg, setOrgActive, changePlan, applyAddon, plans } = useDemoSaaS();
  const [updateOrganization] = useUpdateOrganizationMutation();
  const org = id ? getOrg(id) : undefined;

  const handleToggleActive = async () => {
    if (!org) return;
    await updateOrganization({
      id: org.id,
      body: { is_active: !org.is_active },
    }).unwrap();
    setOrgActive(org.id, !org.is_active);
  };

  if (!org) {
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

  const { plan, limits } = useOrgLimits(org);

  return (
    <section>
      <AdminSubHeader
        showBack
        to="/admin/organizations"
        heading={org.name}
        subh={`${org.contact} · ${org.city}, ${org.state}`}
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
              {plan?.name}
            </Badge>
            <span className="text-xs text-muted-foreground">slug- /{org.slug}</span>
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
          <Info label="Phone" value={org.phone} />
          <Info label="GSTIN" value={org.gstin || "—"} />
          <Info label="Address" value={org.address || "—"} />
          <Info
            label="Location"
            value={`${org.city}, ${org.state}, ${org.country} ${org.pincode}`}
          />
        </div>

        <OrgPublicLinks
          slug={org.slug}
          showEmployeePreschedule={Boolean(
            plan?.features.includes("pre_schedule_check_in"),
          )}
        />

        {org.admin && (
          <div className="bg-white border rounded-2xl p-4 lg:p-5 grid sm:grid-cols-2 gap-3 text-sm">
            <h3 className="font-semibold text-gray-800 sm:col-span-2">
              Org admin
            </h3>
            <Info
              label="Name"
              value={`${org.admin.first_name} ${org.admin.last_name}`}
            />
            <Info label="Email" value={org.admin.email} />
            <Info label="Phone" value={org.admin.phone} />
          </div>
        )}

        <div className="bg-white border rounded-2xl p-4 lg:p-5 space-y-3">
          <h3 className="font-semibold text-gray-800">Usage</h3>
          <UsageMeter label="Users" used={org.users_used} limit={limits.users} />
          <UsageMeter
            label="Admins"
            used={org.org_admins_used}
            limit={limits.org_admins}
          />
          <UsageMeter
            label="Visitors"
            used={org.visitors_used}
            limit={limits.visitors}
          />
          <UsageMeter
            label="Storage"
            used={org.storage_gb_used}
            limit={limits.storage_gb}
            unit=" GB"
          />
        </div>

        <div className="bg-white border rounded-2xl p-4 lg:p-5 space-y-3">
          <h3 className="font-semibold text-gray-800">Change plan</h3>
          <div className="flex flex-wrap gap-2">
            {plans
              .filter((p) => p.is_active || p.id === org.plan_id)
              .map((p) => (
              <Button
                key={p.id}
                size="sm"
                variant={plan?.id === p.id ? "default" : "outline"}
                className={
                  plan?.id === p.id
                    ? "bg-maroon hover:bg-maroon-dark text-white"
                    : ""
                }
                onClick={() => {
                  changePlan(org.id, p.id);
                  toast.success(`Plan set to ${p.name} (demo)`);
                }}
              >
                {p.name}
              </Button>
            ))}
          </div>
        </div>

        <div className="bg-white border rounded-2xl p-4 lg:p-5 space-y-3">
          <h3 className="font-semibold text-gray-800">Modular upgrades</h3>
          <p className="text-xs text-muted-foreground">
            Increase a single limit without changing the base plan.
          </p>
          <div className="grid sm:grid-cols-2 gap-2">
            <AddonBtn
              label="+5 Users"
              onClick={() => {
                applyAddon(org.id, "extra_users", 5);
                toast.success("Added +5 users (demo)");
              }}
            />
            <AddonBtn
              label="+1 Admin"
              onClick={() => {
                applyAddon(org.id, "extra_org_admins", 1);
                toast.success("Added +1 admin (demo)");
              }}
            />
            <AddonBtn
              label="+500 Visitors"
              onClick={() => {
                applyAddon(org.id, "extra_visitors", 500);
                toast.success("Added +500 visitors (demo)");
              }}
            />
            <AddonBtn
              label="+10 GB Storage"
              onClick={() => {
                applyAddon(org.id, "extra_storage_gb", 10);
                toast.success("Added +10 GB storage (demo)");
              }}
            />
          </div>
          <p className="text-xs text-muted-foreground pt-1">
            Current extras: users +{org.extra_users}, admins +{org.extra_org_admins},
            visitors +{org.extra_visitors}, storage +{org.extra_storage_gb} GB
          </p>
        </div>

        <Button variant="outline" onClick={() => navigate("/admin/organizations")}>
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

function AddonBtn({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <Button type="button" variant="outline" className="justify-start" onClick={onClick}>
      {label}
    </Button>
  );
}
