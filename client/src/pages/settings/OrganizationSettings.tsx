import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CustomInputField } from "@/components/form/FormFields";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import OrgPublicLinks from "@/components/saas/OrgPublicLinks";
import {
  DEMO_CURRENT_ORG_ID,
  type Organization,
} from "@/data/demoSaaS";
import { useDemoSaaS } from "@/lib/demoSaaSContext";
import {
  orgSelfSettingsSchema,
  type OrgSelfSettingsFormValues,
} from "@/schema/createOrganizationSchema";
import { toast } from "sonner";

function toFormValues(org: Organization): OrgSelfSettingsFormValues {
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
  };
}

export default function OrganizationSettings() {
  const { getOrg, getPlan, updateOrganization } = useDemoSaaS();
  const org = getOrg(DEMO_CURRENT_ORG_ID);
  const plan = org ? getPlan(org.plan_id) : undefined;
  const showEmployeePreschedule = Boolean(
    plan?.features.includes("pre_schedule_check_in"),
  );

  const { control, handleSubmit } = useForm<OrgSelfSettingsFormValues>({
    resolver: zodResolver(orgSelfSettingsSchema),
    defaultValues: org ? toFormValues(org) : undefined,
    values: org ? toFormValues(org) : undefined,
  });

  if (!org) {
    return (
      <p className="text-sm text-muted-foreground">
        Organization details are unavailable.
      </p>
    );
  }

  const onSubmit = (data: OrgSelfSettingsFormValues) => {
    // Slug is immutable after create — never patch it from settings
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
    });
    toast.success("Organization details updated (demo)");
  };

  return (
    <div className="bg-muted/30 rounded-xl max-w-5xl space-y-6">
      <div>
        <p className="text-lg text-muted-foreground mt-1">
          Update your organization details used across VisitMi
        </p>
      </div>

      <OrgPublicLinks
        slug={org.slug}
        className="max-w-3xl border-0 shadow-sm"
        showEmployeePreschedule={showEmployeePreschedule}
      />

      <Card className="border-0 shadow-sm max-w-3xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 size={18} className="text-maroon" />
            Organization
          </CardTitle>
          <CardDescription>
            Company info for your tenant. Plan changes are handled via
            Subscription.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <CustomInputField
                name="name"
                label="Organization name"
                control={control}
                placeholder="Acme Corp"
                className="sm:col-span-2"
              />
              <div className="sm:col-span-2 space-y-1">
                <CustomInputField
                  name="slug"
                  label="Slug"
                  control={control}
                  placeholder="acme-corp"
                  inputClassName="lowercase"
                  disabled
                />
                <p className="text-[11px] text-muted-foreground ml-0.5">
                  Slug cannot be changed after the organization is created. It
                  is used in your public visitor
                  {showEmployeePreschedule ? " and employee" : ""} links.
                </p>
              </div>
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
              <CustomInputField
                name="country"
                label="Country"
                control={control}
              />
              <CustomInputField
                name="pincode"
                label="Pincode"
                control={control}
              />
            </div>

            <div className="flex justify-end pt-2">
              <Button
                type="submit"
                className="bg-maroon hover:bg-maroon-dark text-white gap-2"
              >
                <Save size={16} />
                Save organization
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
