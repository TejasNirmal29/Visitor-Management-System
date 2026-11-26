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
  Plus,
  Trash2,
  FileCheck2,
  Upload,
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
  type ComplianceDocumentSlot,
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

const COMPLIANCE_PRESETS = [
  { name: "Work Permit", description: "Approved contractor / on-site work permit", is_mandatory: true },
  { name: "Insurance Certificate", description: "Vendor or contractor liability insurance policy", is_mandatory: true },
  { name: "Safety Induction Pass", description: "Valid site safety induction card or clearance", is_mandatory: false },
  { name: "Signed NDA", description: "Signed Non-Disclosure & Confidentiality Agreement", is_mandatory: true },
  { name: "Medical Fitness Certificate", description: "Medical declaration or fitness certificate", is_mandatory: false },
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
    require_disclaimer: Boolean(organization.checkin_form_config?.require_disclaimer),
    disclaimer_text: organization.checkin_form_config?.disclaimer_text || DEFAULT_DISCLAIMER_TEXT,
    require_compliance_documents: Boolean(organization.checkin_form_config?.require_compliance_documents),
    compliance_documents: Array.isArray(organization.checkin_form_config?.compliance_documents)
      ? organization.checkin_form_config.compliance_documents
      : [],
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
        require_compliance_documents: Boolean(organization.checkin_form_config.require_compliance_documents),
        compliance_documents: Array.isArray(organization.checkin_form_config.compliance_documents)
          ? organization.checkin_form_config.compliance_documents
          : [],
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

  const addDocumentSlot = (preset?: { name: string; description: string; is_mandatory: boolean }) => {
    setConfig((prev) => {
      const currentList = prev.compliance_documents || [];
      if (currentList.length >= 10) {
        toast.error("You can configure up to 10 compliance document slots.");
        return prev;
      }
      const newSlot: ComplianceDocumentSlot = {
        id: `doc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        name: preset?.name || "",
        description: preset?.description || "",
        is_mandatory: preset?.is_mandatory ?? true,
      };
      return {
        ...prev,
        require_compliance_documents: true,
        compliance_documents: [...currentList, newSlot],
      };
    });
  };

  const updateDocumentSlot = (id: string, updates: Partial<ComplianceDocumentSlot>) => {
    setConfig((prev) => ({
      ...prev,
      compliance_documents: (prev.compliance_documents || []).map((slot) =>
        slot.id === id ? { ...slot, ...updates } : slot,
      ),
    }));
  };

  const removeDocumentSlot = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      compliance_documents: (prev.compliance_documents || []).filter((slot) => slot.id !== id),
    }));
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
    config.disclaimer_text !== currentConfig.disclaimer_text ||
    config.require_compliance_documents !== currentConfig.require_compliance_documents ||
    JSON.stringify(config.compliance_documents || []) !== JSON.stringify(currentConfig.compliance_documents || []);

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

        {/* Compliance & Entry Documents Section */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 transition-colors">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <FileCheck2 className="size-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Visitor Compliance &amp; Entry Documents (Work Permits, Insurance, etc.)
                </p>
                <p className="mt-0.5 text-xs text-slate-500 leading-relaxed max-w-xl">
                  Require contractors, vendors, and visitors to upload specific on-site work permits, insurance certificates, safety clearance, or NDAs before check-in.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0 pt-1">
              <span
                className={`text-xs font-semibold ${
                  config.require_compliance_documents ? "text-emerald-700 font-bold" : "text-slate-400"
                }`}
              >
                {config.require_compliance_documents ? "Active" : "Disabled"}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(config.require_compliance_documents)}
                onClick={() => toggleKey("require_compliance_documents")}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-emerald-600/20 ${
                  config.require_compliance_documents ? "bg-emerald-600" : "bg-slate-200"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none inline-block size-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    config.require_compliance_documents ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          </div>

          {config.require_compliance_documents && (
            <div className="mt-4 pt-4 border-t border-slate-100 space-y-4">
              {/* Quick Presets */}
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-800">Quick-Add Popular Document Presets:</p>
                <div className="flex flex-wrap gap-1.5">
                  {COMPLIANCE_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => addDocumentSlot(preset)}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50/60 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100 transition-colors"
                    >
                      <Plus className="size-3" />
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Document Slots List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-800">
                    Configured Document Slots ({(config.compliance_documents || []).length}/10):
                  </p>
                  {(config.compliance_documents || []).length < 10 && (
                    <button
                      type="button"
                      onClick={() => addDocumentSlot()}
                      className="inline-flex items-center gap-1 text-xs font-medium text-maroon hover:text-maroon-dark transition-colors"
                    >
                      <Plus className="size-3.5" />
                      Add Custom Document
                    </button>
                  )}
                </div>

                {(!config.compliance_documents || config.compliance_documents.length === 0) ? (
                  <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
                    No documents configured yet. Click a preset above or &ldquo;Add Custom Document&rdquo; to define required visitor documents.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {config.compliance_documents.map((slot, index) => (
                      <div
                        key={slot.id}
                        className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 transition-colors hover:border-slate-300 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-600">
                              {index + 1}
                            </span>
                            <span className="text-xs font-semibold text-slate-700">Document Slot #{index + 1}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => updateDocumentSlot(slot.id, { is_mandatory: !slot.is_mandatory })}
                              className={`rounded px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                                slot.is_mandatory
                                  ? "bg-rose-100 text-rose-700 hover:bg-rose-200"
                                  : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                              }`}
                            >
                              {slot.is_mandatory ? "Mandatory *" : "Optional"}
                            </button>
                            <button
                              type="button"
                              onClick={() => removeDocumentSlot(slot.id)}
                              className="text-slate-400 hover:text-rose-600 p-1 transition-colors"
                              title="Delete document slot"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                              Document Name <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="text"
                              maxLength={100}
                              value={slot.name}
                              onChange={(e) => updateDocumentSlot(slot.id, { name: e.target.value })}
                              placeholder="e.g. Work Permit, Insurance Policy"
                              className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-maroon focus:outline-none focus:ring-1 focus:ring-maroon"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                              Instruction / Helper Description (Optional)
                            </label>
                            <input
                              type="text"
                              maxLength={255}
                              value={slot.description || ""}
                              onChange={(e) => updateDocumentSlot(slot.id, { description: e.target.value })}
                              placeholder="e.g. Approved site contractor permit"
                              className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-maroon focus:outline-none focus:ring-1 focus:ring-maroon"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Live Preview */}
              {(config.compliance_documents && config.compliance_documents.length > 0) && (
                <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/40 p-3 space-y-2">
                  <p className="text-[11px] font-semibold text-emerald-950 flex items-center gap-1.5">
                    <ShieldCheck className="size-3.5" />
                    Live Visitor Check-In Preview (Step 3 &mdash; Compliance &amp; Entry Documents):
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {config.compliance_documents.map((slot) => (
                      <div
                        key={slot.id}
                        className="rounded-lg border border-dashed border-emerald-300 bg-white/80 p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {slot.name || "Untitled Document"}{" "}
                            {slot.is_mandatory ? (
                              <span className="text-rose-600 font-bold">*</span>
                            ) : (
                              <span className="text-slate-400 font-normal text-[10px]">(Optional)</span>
                            )}
                          </p>
                          <p className="text-[10px] text-slate-500 truncate">
                            {slot.description || "PDF, PNG, JPG up to 5 MB"}
                          </p>
                        </div>
                        <div className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-800 shrink-0">
                          <Upload className="size-3" />
                          Choose file
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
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
