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
  ShieldCheck,
  RotateCcw,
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

const DEFAULT_DISCLAIMER_TEXT =
  "I confirm that the details provided are accurate and agree to follow all visitor safety, security, and confidentiality policies while on the premises.";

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
    require_disclaimer: Boolean(organization.checkin_form_config?.require_disclaimer),
    disclaimer_text: organization.checkin_form_config?.disclaimer_text || DEFAULT_DISCLAIMER_TEXT,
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
        require_disclaimer: Boolean(organization.checkin_form_config.require_disclaimer),
        disclaimer_text: organization.checkin_form_config.disclaimer_text || DEFAULT_DISCLAIMER_TEXT,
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
    config.require_phone !== currentConfig.require_phone ||
    config.require_disclaimer !== currentConfig.require_disclaimer ||
    config.disclaimer_text !== currentConfig.disclaimer_text;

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
            const isMandatory = Boolean(config[item.key]);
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

        {/* Visitor Disclaimer & Agreement Section */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                <ShieldCheck className="size-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Visitor Safety &amp; Confidentiality Disclaimer
                </p>
                <p className="mt-0.5 text-xs text-slate-500 leading-relaxed max-w-xl">
                  Require visitors to review and explicitly accept your organization&apos;s premises rules, NDA, or safety guidelines before completing check-in.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0 pt-1">
              <span
                className={`text-xs font-semibold ${
                  config.require_disclaimer ? "text-maroon font-bold" : "text-slate-400"
                }`}
              >
                {config.require_disclaimer ? "Mandatory" : "Disabled"}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(config.require_disclaimer)}
                onClick={() => toggleKey("require_disclaimer")}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-maroon/20 ${
                  config.require_disclaimer ? "bg-maroon" : "bg-slate-200"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none inline-block size-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    config.require_disclaimer ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          </div>

          {config.require_disclaimer && (
            <div className="mt-3 pt-3 border-t border-slate-150 space-y-3">
              <div className="flex items-center justify-between">
                <label htmlFor="disclaimer_text" className="text-xs font-semibold text-slate-800">
                  Custom Disclaimer / Policy Text
                </label>
                <button
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, disclaimer_text: DEFAULT_DISCLAIMER_TEXT }))}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 transition-colors"
                >
                  <RotateCcw className="size-3" />
                  Reset to default template
                </button>
              </div>

              <textarea
                id="disclaimer_text"
                rows={3}
                maxLength={1000}
                value={config.disclaimer_text ?? ""}
                onChange={(e) => setConfig((prev) => ({ ...prev, disclaimer_text: e.target.value }))}
                placeholder="Enter custom disclaimer or safety policy..."
                className="w-full rounded-md border border-slate-200 bg-slate-50/50 p-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-maroon focus:bg-white focus:outline-none focus:ring-1 focus:ring-maroon transition-all"
              />
              <div className="flex justify-between items-center text-[11px] text-slate-400">
                <span>Visitors must check a mandatory box agreeing to this text before check-in.</span>
                <span>{(config.disclaimer_text || "").length}/1000 characters</span>
              </div>

              {/* Live Preview */}
              <div className="rounded-lg border border-amber-200/70 bg-amber-50/40 p-3 space-y-2">
                <p className="text-[11px] font-semibold text-amber-900 flex items-center gap-1.5">
                  <ShieldCheck className="size-3.5" />
                  Live Visitor Check-In Preview:
                </p>
                <p className="text-[11px] text-slate-700 leading-relaxed italic bg-white/70 p-2.5 rounded border border-amber-100">
                  &ldquo;{config.disclaimer_text?.trim() || DEFAULT_DISCLAIMER_TEXT}&rdquo;
                </p>
                <div className="flex items-center gap-2 pt-1 text-[11px] font-medium text-slate-900">
                  <input type="checkbox" disabled checked className="size-3.5 rounded text-maroon accent-maroon" />
                  <span>I have read and agree to the above terms and safety regulations <span className="text-red-500">*</span></span>
                </div>
              </div>
            </div>
          )}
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
