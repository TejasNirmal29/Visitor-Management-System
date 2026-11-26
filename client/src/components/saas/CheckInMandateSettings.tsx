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
  Sparkles,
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
  is_recommended?: boolean;
}

const CORE_MANDATE_ITEMS: MandateItem[] = [
  {
    key: "require_visitor_photo",
    title: "Live Visitor Photo Capture",
    description: "Webcam / camera facial capture before entry.",
    icon: Camera,
    is_recommended: true,
  },
  {
    key: "require_phone",
    title: "Visitor Phone Number",
    description: "Mobile number for gate lookups & emergency security alerts.",
    icon: Phone,
    is_recommended: true,
  },
  {
    key: "require_email",
    title: "Visitor Email Address",
    description: "Email address for digital pass delivery and audit verification.",
    icon: Mail,
    is_recommended: true,
  },
  {
    key: "require_company",
    title: "Company / Organization Name",
    description: "Employer or client agency the visitor represents.",
    icon: Building2,
    is_recommended: true,
  },
];

const ADDITIONAL_MANDATE_ITEMS: MandateItem[] = [
  {
    key: "require_id_document",
    title: "Government ID Number & Details",
    description: "Document type & ID number (Aadhaar, PAN, Passport, DL).",
    icon: FileText,
  },
  {
    key: "require_id_document_upload",
    title: "ID Document Photo / PDF",
    description: "Physical photo or PDF proof of government ID card.",
    icon: FileUp,
  },
  {
    key: "require_laptop",
    title: "Laptops & Electronic Assets",
    description: "Make, model, and serial number for electronic devices.",
    icon: Laptop,
  },
  {
    key: "require_vehicle",
    title: "Vehicle Registration Number",
    description: "Vehicle license plate number upon premises entry.",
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

  const renderMandateItem = (item: MandateItem) => {
    const Icon = item.icon;
    const isMandatory = Boolean(config[item.key]);
    return (
      <div
        key={item.key}
        className="flex items-center justify-between gap-3 p-3 transition-colors hover:bg-slate-50/80"
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <div className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${
            item.is_recommended ? "bg-emerald-100/70 text-emerald-800" : "bg-slate-100 text-slate-700"
          }`}>
            <Icon className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-semibold text-slate-900 truncate">
                {item.title}
              </span>
              {item.is_recommended && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-1.5 py-0.2 text-[9px] font-bold text-emerald-800 tracking-wide uppercase">
                  <Sparkles className="size-2.5" />
                  Recommended
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 truncate max-w-sm">
              {item.description}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`text-[11px] font-semibold w-16 text-right ${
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
            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-maroon/20 ${
              isMandatory ? "bg-maroon" : "bg-slate-200"
            }`}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none inline-block size-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                isMandatory ? "translate-x-4" : "translate-x-0"
              }`}
            />
          </button>
        </div>
      </div>
    );
  };

  return (
    <Card className="border-0 shadow-sm max-w-5xl">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldAlert size={18} className="text-maroon" />
            Check-In Form Mandate Categories
          </CardTitle>
          <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
            Kiosk &amp; Receptionist
          </span>
        </div>
        <CardDescription className="text-xs">
          Configure which details are strictly required vs. optional across all check-ins (public kiosk, walk-in, returning visitors, and prescheduled arrivals).
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4 pt-1">
        {/* Recommended Core Security Standard Callout */}
        <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200/90 bg-emerald-50/70 p-2.5 text-xs text-emerald-950">
          <ShieldCheck className="size-4 shrink-0 text-emerald-700 mt-0.5" />
          <p className="leading-relaxed">
            <strong>Recommended Security Standard:</strong> Keeping <strong>Photo</strong>, <strong>Phone</strong>, <strong>Email</strong>, and <strong>Company</strong> set to <strong>Mandatory</strong> ensures reliable visitor identity verification, digital gate pass delivery, and accurate audit security.
          </p>
        </div>

        {/* 2-Column Responsive Grid for Mandate Items */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Column 1: Core Identity (Recommended) */}
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden shadow-2xs">
            <div className="border-b border-slate-100 bg-slate-50/80 px-3 py-2 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                1. Core Visitor Identity
              </span>
              <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded-full">
                Keep Mandatory
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {CORE_MANDATE_ITEMS.map(renderMandateItem)}
            </div>
          </div>

          {/* Column 2: Additional Requirements & Assets */}
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden shadow-2xs">
            <div className="border-b border-slate-100 bg-slate-50/80 px-3 py-2 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                2. Additional Verifications &amp; Assets
              </span>
              <span className="text-[10px] font-medium text-slate-500">
                Optional by default
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {ADDITIONAL_MANDATE_ITEMS.map(renderMandateItem)}
            </div>
          </div>
        </div>

        {/* Visitor Disclaimer & Agreement Section */}
        <div className="rounded-lg border border-slate-200 bg-white p-3.5 transition-colors shadow-2xs space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
                <ShieldCheck className="size-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  Visitor Safety &amp; Confidentiality Disclaimer
                </p>
                <p className="text-[11px] text-slate-500">
                  Require visitors to check a mandatory agreement box before check-in.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`text-[11px] font-semibold w-16 text-right ${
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
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-maroon/20 ${
                  config.require_disclaimer ? "bg-maroon" : "bg-slate-200"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none inline-block size-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    config.require_disclaimer ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          </div>

          {config.require_disclaimer && (
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="disclaimer_text" className="text-[11px] font-semibold text-slate-700">
                  Disclaimer / Policy Declaration Text:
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
                rows={2}
                maxLength={1000}
                value={config.disclaimer_text ?? ""}
                onChange={(e) => setConfig((prev) => ({ ...prev, disclaimer_text: e.target.value }))}
                placeholder="Enter custom disclaimer or safety policy..."
                className="w-full rounded-md border border-slate-200 bg-slate-50/50 p-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-maroon focus:bg-white focus:outline-none focus:ring-1 focus:ring-maroon transition-all"
              />
              <div className="flex justify-between items-center text-[10px] text-slate-400">
                <span>Visitors must check `[X] I agree to the visitor declaration &amp; safety policies` before check-in.</span>
                <span>{(config.disclaimer_text || "").length}/1000 characters</span>
              </div>
            </div>
          )}
        </div>

        {/* Compliance & Entry Documents Section */}
        <div className="rounded-lg border border-slate-200 bg-white p-3.5 transition-colors shadow-2xs space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100/70 text-emerald-800">
                <FileCheck2 className="size-4" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  Visitor Compliance &amp; Entry Documents (Work Permits, Insurance, etc.)
                </p>
                <p className="text-[11px] text-slate-500">
                  Require visitors, contractors, or vendors to upload entry documents before check-in.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`text-[11px] font-semibold w-16 text-right ${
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
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-emerald-600/20 ${
                  config.require_compliance_documents ? "bg-emerald-600" : "bg-slate-200"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`pointer-events-none inline-block size-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    config.require_compliance_documents ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          </div>

          {config.require_compliance_documents && (
            <div className="pt-2 border-t border-slate-100 space-y-3">
              {/* Quick-Add Presets */}
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-700">Quick-Add Popular Document Presets:</span>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {COMPLIANCE_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => addDocumentSlot(preset)}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50/50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 transition-colors"
                    >
                      <Plus className="size-3" />
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Document Slots List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wider">
                    Configured Document Slots ({(config.compliance_documents || []).length}/10):
                  </span>
                  {(config.compliance_documents || []).length < 10 && (
                    <button
                      type="button"
                      onClick={() => addDocumentSlot()}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-maroon hover:text-maroon-dark transition-colors"
                    >
                      <Plus className="size-3.5" />
                      Add Custom Document
                    </button>
                  )}
                </div>

                {(!config.compliance_documents || config.compliance_documents.length === 0) ? (
                  <div className="rounded-lg border border-dashed border-slate-200 p-3 text-center text-xs text-slate-400">
                    No documents configured yet. Click a preset above or &ldquo;Add Custom Document&rdquo;.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {config.compliance_documents.map((slot, index) => (
                      <div
                        key={slot.id}
                        className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 transition-colors hover:border-slate-300 space-y-2"
                      >
                        {/* Slot Header with Clear Segmented Toggle */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="flex size-4.5 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-700">
                              {index + 1}
                            </span>
                            <span className="text-xs font-semibold text-slate-800">
                              Document #{index + 1}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {/* Clear, Unambiguous Segmented Control */}
                            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
                              <button
                                type="button"
                                onClick={() => updateDocumentSlot(slot.id, { is_mandatory: true })}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all ${
                                  slot.is_mandatory
                                    ? "bg-white text-rose-700 shadow-xs border border-slate-200/60 font-bold"
                                    : "text-slate-500 hover:text-slate-800"
                                }`}
                              >
                                Mandatory *
                              </button>
                              <button
                                type="button"
                                onClick={() => updateDocumentSlot(slot.id, { is_mandatory: false })}
                                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all ${
                                  !slot.is_mandatory
                                    ? "bg-white text-slate-800 shadow-xs border border-slate-200/60 font-semibold"
                                    : "text-slate-500 hover:text-slate-800"
                                }`}
                              >
                                Optional
                              </button>
                            </div>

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

                        {/* Side-by-side Inputs */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                              Document Name <span className="text-red-500">*</span>
                            </label>
                            <input
                              type="text"
                              maxLength={100}
                              value={slot.name}
                              onChange={(e) => updateDocumentSlot(slot.id, { name: e.target.value })}
                              placeholder="e.g. Work Permit, Insurance Policy"
                              className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:border-maroon focus:outline-none focus:ring-1 focus:ring-maroon"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                              Helper Description (Optional)
                            </label>
                            <input
                              type="text"
                              maxLength={255}
                              value={slot.description || ""}
                              onChange={(e) => updateDocumentSlot(slot.id, { description: e.target.value })}
                              placeholder="e.g. Approved site contractor permit"
                              className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:border-maroon focus:outline-none focus:ring-1 focus:ring-maroon"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Save Action Bar */}
        <div className="flex items-center justify-between pt-1">
          <p className="text-xs text-slate-500">
            {hasChanges
              ? "You have unsaved changes to your mandate settings."
              : "All settings are up to date."}
          </p>
          <Button
            type="button"
            onClick={handleSave}
            disabled={isUpdating || !hasChanges}
            className="bg-maroon hover:bg-maroon-dark text-white gap-2 h-9 text-xs"
          >
            {isUpdating ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Save size={14} />
            )}
            Save mandate rules
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
