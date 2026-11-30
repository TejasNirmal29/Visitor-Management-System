import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSelector } from "react-redux";
import { Building2, Loader2, Save } from "lucide-react";
import { notify as toast } from "@/lib/utils/toasts";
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
import { selectUser } from "@/lib/features/auth/authSlice";
import {
  useGetMyOrganizationQuery,
  useUpdateMyOrganizationMutation,
  type ApiOrganization,
} from "@/lib/features/platform/platformApi";
import {
  orgSelfSettingsSchema,
  type OrgSelfSettingsFormValues,
} from "@/schema/createOrganizationSchema";

function toFormValues(org: ApiOrganization): OrgSelfSettingsFormValues {
  return {
    name: org.name,
    slug: org.slug,
    email: org.email,
    phone: org.phone,
    address: org.address || "",
    city: org.city,
    state: org.state,
    country: org.country,
    pincode: org.pincode || "",
    gstin: org.gstin || "",
  };
}

function hasFeature(
  features: ApiOrganization["features"],
  key: string,
): boolean {
  if (Array.isArray(features)) return features.includes(key as never);
  if (features && typeof features === "object") {
    return Boolean((features as Record<string, boolean>)[key]);
  }
  return false;
}

export default function OrganizationSettings() {
  const user = useSelector(selectUser);
  const organizationId = user?.organization_id ?? "";

  const {
    data: org,
    isLoading,
    isError,
  } = useGetMyOrganizationQuery(undefined, {
    skip: !organizationId,
  });

  const [updateOrganization, { isLoading: isUpdating }] =
    useUpdateMyOrganizationMutation();

  const { control, handleSubmit, reset } = useForm<OrgSelfSettingsFormValues>({
    resolver: zodResolver(orgSelfSettingsSchema),
    defaultValues: org ? toFormValues(org) : undefined,
  });

  useEffect(() => {
    if (org) reset(toFormValues(org));
  }, [org, reset]);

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
        Loading organization…
      </div>
    );
  }

  if (isError || !org) {
    return (
      <p className="text-sm text-muted-foreground">
        Organization details are unavailable.
      </p>
    );
  }

  const showEmployeePreschedule = hasFeature(
    org.features,
    "pre_schedule_check_in",
  );

  const onSubmit = async (data: OrgSelfSettingsFormValues) => {
    const body = {
      name: data.name,
      email: data.email,
      phone: data.phone,
      address: data.address,
      city: data.city,
      state: data.state,
      country: data.country,
      pincode: data.pincode,
      gstin: data.gstin,
    };
    try {
      await updateOrganization(body).unwrap();
      toast.success("Organization settings updated.");
    } catch (error) {
      const message = (error as { data?: { message?: string } })?.data?.message;
      toast.error(message || "Could not update organization settings.");
    }
  };

  return (
    <div className="bg-muted/30 rounded-xl max-w-5xl space-y-6">
      <div>
        <p className="text-lg text-muted-foreground mt-1">
          Update your organization details used across Visit MI
        </p>
      </div>

      <OrgPublicLinks
        links={org.links}
        slug={org.slug}
        organizationName={org.name}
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
                {org.slug && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => {
                        const url = `${window.location.origin}/visitor-check-in/${org.slug}`;
                        void navigator.clipboard.writeText(url);
                        toast.success("Public Check-In URL copied");
                      }}
                    >
                      Copy Public Check-In URL
                    </Button>
                    {showEmployeePreschedule && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs"
                        onClick={() => {
                          const url = `${window.location.origin}/employee/${org.slug}`;
                          void navigator.clipboard.writeText(url);
                          toast.success("Pre-Schedule URL copied");
                        }}
                      >
                        Copy Pre-Schedule URL
                      </Button>
                    )}
                  </div>
                )}
              </div>
              <CustomInputField
                name="email"
                label="Organization email"
                type="email"
                control={control}
                placeholder="hello@acme.com"
              />
              <CustomInputField
                name="phone"
                label="Organization phone"
                control={control}
                placeholder="Phone number"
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
                disabled={isUpdating}
                className="bg-maroon hover:bg-maroon-dark text-white gap-2"
              >
                {isUpdating ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Save size={16} />
                )}
                Save organization
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
