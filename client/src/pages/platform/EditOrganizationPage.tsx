import { Link, useNavigate, useParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import AdminSubHeader from "@/components/AdminSubHeader";
import { Button } from "@/components/ui/button";
import { CustomInputField, SelectField } from "@/components/form/FormFields";
import { useDemoSaaS } from "@/lib/demoSaaSContext";
import { type Organization } from "@/data/demoSaaS";
import {
  editOrganizationSchema,
  type EditOrganizationFormValues,
} from "@/schema/createOrganizationSchema";
import { toast } from "sonner";

function orgToFormValues(org: Organization): EditOrganizationFormValues {
  return {
    name: org.name,
    slug: org.slug,
    contact: org.contact,
    phone: org.phone,
    address: org.address || "",
    city: org.city,
    state: org.state,
    country: org.country,
    pincode: org.pincode,
    gstin: org.gstin || "",
    plan_id: org.plan_id,
    admin_first_name: org.admin?.first_name || "",
    admin_last_name: org.admin?.last_name || "",
    admin_email: org.admin?.email || "",
    admin_phone: org.admin?.phone || "",
  };
}

function EditOrganizationForm({ org }: { org: Organization }) {
  const navigate = useNavigate();
  const { updateOrganization, plans } = useDemoSaaS();

  const { control, handleSubmit } = useForm<EditOrganizationFormValues>({
    resolver: zodResolver(editOrganizationSchema),
    defaultValues: orgToFormValues(org),
  });

  const onSubmit = (data: EditOrganizationFormValues) => {
    updateOrganization(org.id, {
      name: data.name,
      contact: data.contact,
      phone: data.phone,
      address: data.address || "",
      city: data.city,
      state: data.state,
      country: data.country,
      pincode: data.pincode,
      gstin: data.gstin || "",
      plan_id: data.plan_id,
      admin: {
        first_name: data.admin_first_name,
        last_name: data.admin_last_name,
        email: data.admin_email,
        phone: data.admin_phone,
      },
    });
    toast.success(`"${data.name}" updated (demo)`);
    navigate(`/admin/organizations/${org.id}`);
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="px-4 lg:px-10 py-6 max-w-3xl mx-auto space-y-4"
    >
      <div className="bg-white border rounded-2xl p-4 lg:p-6 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-gray-800">
            Organization details
          </h2>
          <p className="text-xs text-muted-foreground">
            Company info and subscription plan
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <CustomInputField
            name="name"
            label="Organization name"
            control={control}
            placeholder="Acme Corp"
            className="sm:col-span-2"
          />
          <div className="space-y-1">
            <CustomInputField
              name="slug"
              label="Slug"
              control={control}
              placeholder="acme-corp"
              inputClassName="lowercase"
              disabled
            />
            <p className="text-[11px] text-muted-foreground">
              Slug cannot be changed after create (used in public URLs).
            </p>
          </div>
          <SelectField
            name="plan_id"
            label="Plan"
            control={control}
            options={plans
              .filter((p) => p.is_active || p.id === org.plan_id)
              .map((p) => ({
                label: p.name,
                value: p.id,
              }))}
          />
          <CustomInputField
            name="contact"
            label="Contact person"
            control={control}
            placeholder="Full name"
          />
          <CustomInputField
            name="phone"
            label="Organization phone"
            control={control}
            placeholder="10-digit phone"
          />
          <CustomInputField
            name="gstin"
            label="GSTIN"
            control={control}
            placeholder="Optional"
            required={false}
          />
          <CustomInputField
            name="address"
            label="Address"
            control={control}
            placeholder="Street address"
            className="sm:col-span-2"
            required={false}
          />
          <CustomInputField name="city" label="City" control={control} />
          <CustomInputField name="state" label="State" control={control} />
          <CustomInputField name="country" label="Country" control={control} />
          <CustomInputField name="pincode" label="Pincode" control={control} />
        </div>
      </div>

      <div className="bg-white border rounded-2xl p-4 lg:p-6 space-y-3">
        <div>
          <h2 className="text-base font-semibold text-gray-800">
            Org admin details
          </h2>
          <p className="text-xs text-muted-foreground">
            Update admin profile. Password is not changed here — use a separate
            reset later.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <CustomInputField
            name="admin_first_name"
            label="First name"
            control={control}
            placeholder="Aman"
          />
          <CustomInputField
            name="admin_last_name"
            label="Last name"
            control={control}
            placeholder="Shah"
          />
          <CustomInputField
            name="admin_email"
            label="Email"
            type="email"
            control={control}
            placeholder="admin@acme.com"
          />
          <CustomInputField
            name="admin_phone"
            label="Phone"
            control={control}
            placeholder="10-digit phone"
          />
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate(`/admin/organizations/${org.id}`)}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          className="bg-maroon hover:bg-maroon-dark text-white"
        >
          Save changes
        </Button>
      </div>
    </form>
  );
}

export default function EditOrganizationPage() {
  const { id } = useParams<{ id: string }>();
  const { getOrg } = useDemoSaaS();
  const org = id ? getOrg(id) : undefined;

  if (!org) {
    return (
      <section>
        <AdminSubHeader
          showBack
          to="/admin/organizations"
          heading="Edit Organization"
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

  return (
    <section>
      <AdminSubHeader
        showBack
        to={`/admin/organizations/${org.id}`}
        heading="Edit Organization"
        subh="Update organization and org admin details"
      />
      {/* key remounts form when switching orgs so Select gets correct initial plan */}
      <EditOrganizationForm key={org.id} org={org} />
    </section>
  );
}
