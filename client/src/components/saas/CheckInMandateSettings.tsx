import { useState, useEffect } from "react";
import {
  FileText,
  FileUp,
  Camera,
  Building2,
  Laptop,
  Car,
  Mail,
  Phone,
  Save,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { notify as toast } from "@/lib/utils/toasts";
import {
  useUpdateMyOrganizationCheckInConfigMutation,
  type ApiOrganization,
  type CheckInFormConfig,
} from "@/lib/features/platform/platformApi";

interface CheckInMandateSettingsProps {
  organization: ApiOrganization;
}

interface MandateItem {
  key: keyof CheckInFormConfig;
  title: string;
  description: string;
  icon: typeof FileText;
}

const MANDATE_ITEMS: MandateItem[] = [
  {
    key: "require_visitor_photo",
    title: "Live Visitor Photo Capture",
    description:
      "Require a webcam / camera photo of the visitor's face before check-in can be submitted.",
    icon: Camera,
  },
  {
    key: "require_company",
    title: "Company / Organization Name",
    description:
      "Require visitors to declare the company, client, or organization they represent.",
    icon: Building2,
  },
  {
    key: "require_email",
    title: "Visitor Email Address",
    description:
      "Require visitor email for sending meeting confirmations, digital passes, and security alerts.",
    icon: Mail,
  },
  {
    key: "require_phone",
    title: "Visitor Phone Number",
    description:
      "Require visitor phone number for emergency gate lookups.",
    icon: Phone,
  },
  {
    key: "require_id_document",
    title: "Government ID Number & Details",
    description:
      "Require visitors to select an ID type (Aadhaar, PAN, Passport, Driving License, or other) and enter their document number.",
    icon: FileText,
  },
  {
    key: "require_id_document_upload",
    title: "Government ID Document Upload / Photo",
    description:
      "Require visitors to upload or capture a photo/PDF of their physical government ID card.",
    icon: FileUp,
  },
  {
    key: "require_laptop",
    title: "Laptops & Electronic Assets",
    description:
      "Require visitors carrying laptops or tablets to declare make, model, and serial number.",
    icon: Laptop,
  },
  {
    key: "require_vehicle",
    title: "Vehicle Registration Number",
    description:
      "Require visitors entering with a vehicle to provide their license plate number.",
    icon: Car,
  },
];

export default function CheckInMandateSettings({
  organization,
}: CheckInMandateSettingsProps) {
  const currentConfig: CheckInFormConfig = {
    require_id_document: Boolean(organization.checkin_form_config?.require_id_document),
    require_id_document_upload: Boolean(organization.checkin_form_config?.require_id_document_upload),
    require_visitor_photo: organization.checkin_form_config?.require_visitor_photo !== false,
    require_company: organization.checkin_form_config?.require_company !== false,
    require_laptop: Boolean(organization.checkin_form_config?.require_laptop),
    require_vehicle: Boolean(organization.checkin_form_config?.require_vehicle),
    require_email: organization.checkin_form_config?.require_email !== false,
    require_phone: organization.checkin_form_config?.require_phone !== false,
  };

  const [config, setConfig] = useState<CheckInFormConfig>(currentConfig);
  const [updateConfig, { isLoading: isUpdating }] =
    useUpdateMyOrganizationCheckInConfigMutation();

  useEffect(() => {
    if (organization.checkin_form_config) {
      setConfig({
        require_id_document: Boolean(organization.checkin_form_config.require_id_document),
        require_id_document_upload: Boolean(organization.checkin_form_config.require_id_document_upload),
        require_visitor_photo: organization.checkin_form_config.require_visitor_photo !== false,
        require_company: organization.checkin_form_config.require_company !== false,
        require_laptop: Boolean(organization.checkin_form_config.require_laptop),
        require_vehicle: Boolean(organization.checkin_form_config.require_vehicle),
        require_email: organization.checkin_form_config.require_email !== false,
        require_phone: organization.checkin_form_config.require_phone !== false,
      });
    }
  }, [organization.checkin_form_config]);

  const toggleKey = (key: keyof CheckInFormConfig) => {
    setConfig((prev) => {
      const nextVal = !prev[key];
      const updated = {
        ...prev,
        [key]: nextVal,
      };
      if (key === "require_id_document_upload" && nextVal) {
        updated.require_id_document = true;
      }
      if (key === "require_id_document" && !nextVal) {
        updated.require_id_document_upload = false;
      }
      return updated;
    });
  };

  const hasChanges =
    config.require_id_document !== currentConfig.require_id_document ||
    config.require_id_document_upload !== currentConfig.require_id_document_upload ||
    config.require_visitor_photo !== currentConfig.require_visitor_photo ||
    config.require_company !== currentConfig.require_company ||
    config.require_laptop !== currentConfig.require_laptop ||
    config.require_vehicle !== currentConfig.require_vehicle ||
    config.require_email !== currentConfig.require_email ||
    config.require_phone !== currentConfig.require_phone;

  const handleSave = async () => {
    try {
      await updateConfig(config).unwrap();
      toast.success("Check-in form mandate rules updated successfully.");
    } catch (error) {
      const message = (error as { data?: { message?: string } })?.data?.message;
      toast.error(message || "Failed to save check-in form rules.");
    }
  };

  return (
    <Card className="border-0 shadow-sm max-w-3xl">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert size={18} className="text-maroon" />
            Check-In Form Mandate Categories
          </CardTitle>
          <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
            Kiosk &amp; Receptionist
          </span>
        </div>
        <CardDescription>
          Configure which information is strictly mandatory (required) vs. optional
          across all check-ins (walk-in, returning visitors, prescheduled arrivals, and public kiosk).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
          {MANDATE_ITEMS.map((item) => {
            const Icon = item.icon;
            const isMandatory = config[item.key];
            return (
              <div
                key={item.key}
                className="flex items-start justify-between gap-4 p-4 transition-colors hover:bg-slate-50/70"
              >
                <div className="flex items-start gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                    <Icon className="size-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 leading-relaxed max-w-xl">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 pt-1">
                  <span
                    className={`text-xs font-semibold ${
                      isMandatory ? "text-maroon font-bold" : "text-slate-400"
                    }`}
                  >
                    {isMandatory ? "Mandatory" : "Optional"}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isMandatory}
                    onClick={() => toggleKey(item.key)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-maroon/20 ${
                      isMandatory ? "bg-maroon" : "bg-slate-200"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none inline-block size-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        isMandatory ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-slate-500">
            {hasChanges
              ? "You have unsaved changes to your mandate settings."
              : "All settings are up to date with your check-in portal."}
          </p>
          <Button
            type="button"
            onClick={handleSave}
            disabled={isUpdating || !hasChanges}
            className="bg-maroon hover:bg-maroon-dark text-white gap-2"
          >
            {isUpdating ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Save size={16} />
            )}
            Save mandate rules
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
