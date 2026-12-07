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
  X,
  Users,
  UserCheck,
  ClipboardList,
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
  icon: typeof FileText;
  is_recommended?: boolean;
}

const CORE_MANDATE_ITEMS: MandateItem[] = [
  {
    key: "require_visitor_photo",
    title: "Visitor Photo",
    icon: Camera,
    is_recommended: true,
  },
  {
    key: "require_phone",
    title: "Phone Number",
    icon: Phone,
    is_recommended: true,
  },
  {
    key: "require_email",
    title: "Email Address",
    icon: Mail,
    is_recommended: true,
  },
  {
    key: "require_company",
    title: "Company Name",
    icon: Building2,
    is_recommended: true,
  },
  {
    key: "require_host",
    title: "Whom to Meet",
    icon: UserCheck,
    is_recommended: true,
  },
  {
    key: "require_purpose",
    title: "Purpose of Meeting",
    icon: ClipboardList,
    is_recommended: true,
  },
];

const ADDITIONAL_MANDATE_ITEMS: MandateItem[] = [
  {
    key: "require_id_document",
    title: "Government ID Number",
    icon: FileText,
  },
  {
    key: "require_id_document_upload",
    title: "ID Document Upload",
    icon: FileUp,
  },
  {
    key: "require_laptop",
    title: "Laptops & Assets",
    icon: Laptop,
  },
  {
    key: "require_vehicle",
    title: "Vehicle Plate Number",
    icon: Car,
  },
];

const DEFAULT_DISCLAIMER_TEXT =
  "I confirm that the details provided are accurate and agree to follow all visitor safety, security, and confidentiality policies while on the premises.";

const COMPLIANCE_PRESETS = [
  { name: "Work Permit", description: "Approved contractor work permit", is_mandatory: true },
  { name: "Insurance Certificate", description: "Vendor liability insurance policy", is_mandatory: true },
  { name: "Safety Induction Pass", description: "Site safety induction clearance", is_mandatory: false },
  { name: "Signed NDA", description: "Non-Disclosure Agreement", is_mandatory: true },
  { name: "Medical Certificate", description: "Medical fitness declaration", is_mandatory: false },
];

const STANDARD_ID_OPTIONS: { id: "aadhaar" | "pan" | "driving_license" | "passport"; label: string }[] = [
  { id: "passport", label: "Passport" },
  { id: "driving_license", label: "Driver's License" },
  { id: "aadhaar", label: "Aadhaar Card" },
  { id: "pan", label: "PAN Card" },
];

const STANDARD_CATEGORY_OPTIONS: { id: string; label: string }[] = [
  { id: "guest", label: "Guest" },
  { id: "contractor", label: "Contractor" },
  { id: "vendor", label: "Vendor" },
  { id: "technician", label: "Technician" },
  { id: "auditor", label: "Auditor" },
  { id: "consultant", label: "Consultant" },
  { id: "interviewee", label: "Interview Candidate" },
  { id: "delivery", label: "Delivery" },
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
    require_host: organization.checkin_form_config?.require_host !== false,
    require_purpose: organization.checkin_form_config?.require_purpose !== false,
    require_disclaimer: Boolean(organization.checkin_form_config?.require_disclaimer),
    disclaimer_text: organization.checkin_form_config?.disclaimer_text || DEFAULT_DISCLAIMER_TEXT,
    require_compliance_documents: Boolean(organization.checkin_form_config?.require_compliance_documents),
    compliance_documents: Array.isArray(organization.checkin_form_config?.compliance_documents)
      ? organization.checkin_form_config.compliance_documents
      : [],
    custom_id_types: Array.isArray(organization.checkin_form_config?.custom_id_types)
      ? organization.checkin_form_config.custom_id_types
      : [],
    enabled_default_id_types: Array.isArray(organization.checkin_form_config?.enabled_default_id_types) && organization.checkin_form_config.enabled_default_id_types.length > 0
      ? organization.checkin_form_config.enabled_default_id_types
      : ["aadhaar", "pan", "driving_license", "passport"],
    require_visitor_category: Boolean(organization.checkin_form_config?.require_visitor_category),
    enabled_default_categories: Array.isArray(organization.checkin_form_config?.enabled_default_categories) && organization.checkin_form_config.enabled_default_categories.length > 0
      ? organization.checkin_form_config.enabled_default_categories
      : ["guest", "contractor", "vendor", "technician", "auditor", "consultant", "interviewee", "delivery"],
    custom_visitor_categories: Array.isArray(organization.checkin_form_config?.custom_visitor_categories)
      ? organization.checkin_form_config.custom_visitor_categories
      : [],
    default_visitor_category: organization.checkin_form_config?.default_visitor_category || "guest",
  };

  const [config, setConfig] = useState<CheckInFormConfig>(currentConfig);
  const [customIdInput, setCustomIdInput] = useState("");
  const [customCategoryInput, setCustomCategoryInput] = useState("");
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
        require_host: organization.checkin_form_config.require_host !== false,
        require_purpose: organization.checkin_form_config.require_purpose !== false,
        require_disclaimer: Boolean(organization.checkin_form_config.require_disclaimer),
        disclaimer_text: organization.checkin_form_config.disclaimer_text || DEFAULT_DISCLAIMER_TEXT,
        require_compliance_documents: Boolean(organization.checkin_form_config.require_compliance_documents),
        compliance_documents: Array.isArray(organization.checkin_form_config.compliance_documents)
          ? organization.checkin_form_config.compliance_documents
          : [],
        custom_id_types: Array.isArray(organization.checkin_form_config.custom_id_types)
          ? organization.checkin_form_config.custom_id_types
          : [],
        enabled_default_id_types: Array.isArray(organization.checkin_form_config.enabled_default_id_types) && organization.checkin_form_config.enabled_default_id_types.length > 0
          ? organization.checkin_form_config.enabled_default_id_types
          : ["aadhaar", "pan", "driving_license", "passport"],
        require_visitor_category: Boolean(organization.checkin_form_config.require_visitor_category),
        enabled_default_categories: Array.isArray(organization.checkin_form_config.enabled_default_categories) && organization.checkin_form_config.enabled_default_categories.length > 0
          ? organization.checkin_form_config.enabled_default_categories
          : ["guest", "contractor", "vendor", "technician", "auditor", "consultant", "interviewee", "delivery"],
        custom_visitor_categories: Array.isArray(organization.checkin_form_config.custom_visitor_categories)
          ? organization.checkin_form_config.custom_visitor_categories
          : [],
        default_visitor_category: organization.checkin_form_config.default_visitor_category || "guest",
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

  const handleAddCustomIdType = () => {
    const trimmed = customIdInput.trim();
    if (!trimmed) return;
    if (trimmed.length > 50) {
      toast.error("Document name must be 50 characters or fewer.");
      return;
    }
    const currentList = config.custom_id_types || [];
    if (currentList.length >= 15) {
      toast.error("You can add up to 15 custom document types.");
      return;
    }
    if (currentList.some((t) => t.toLowerCase() === trimmed.toLowerCase())) {
      toast.error(`"${trimmed}" is already in your document list.`);
      return;
    }
    setConfig((prev) => ({
      ...prev,
      custom_id_types: [...(prev.custom_id_types || []), trimmed],
    }));
    setCustomIdInput("");
  };

  const handleRemoveCustomIdType = (typeName: string) => {
    setConfig((prev) => ({
      ...prev,
      custom_id_types: (prev.custom_id_types || []).filter((t) => t !== typeName),
    }));
  };

  const toggleStandardIdType = (typeKey: "aadhaar" | "pan" | "driving_license" | "passport") => {
    setConfig((prev) => {
      const currentList = prev.enabled_default_id_types || ["aadhaar", "pan", "driving_license", "passport"];
      const exists = currentList.includes(typeKey);
      const nextList = exists
        ? currentList.filter((k) => k !== typeKey)
        : [...currentList, typeKey];
      return {
        ...prev,
        enabled_default_id_types: nextList,
      };
    });
  };

  const applyRegionalPreset = (preset: "usa" | "india" | "uae" | "global") => {
    if (preset === "usa") {
      setConfig((prev) => ({
        ...prev,
        enabled_default_id_types: ["driving_license", "passport"],
        custom_id_types: Array.from(new Set([...(prev.custom_id_types || []), "State ID", "Green Card"])),
      }));
      toast.success("Applied US Standard ID preset.");
    } else if (preset === "india") {
      setConfig((prev) => ({
        ...prev,
        enabled_default_id_types: ["aadhaar", "pan", "driving_license", "passport"],
      }));
      toast.success("Applied India Standard ID preset.");
    } else if (preset === "uae") {
      setConfig((prev) => ({
        ...prev,
        enabled_default_id_types: ["passport", "driving_license"],
        custom_id_types: Array.from(new Set([...(prev.custom_id_types || []), "Emirates ID"])),
      }));
      toast.success("Applied UAE Standard ID preset.");
    } else if (preset === "global") {
      setConfig((prev) => ({
        ...prev,
        enabled_default_id_types: ["passport", "driving_license"],
        custom_id_types: Array.from(new Set([...(prev.custom_id_types || []), "National ID Card"])),
      }));
      toast.success("Applied Global Standard ID preset.");
    }
  };

  const handleAddCustomCategory = () => {
    const trimmed = customCategoryInput.trim();
    if (!trimmed) return;
    if (trimmed.length > 50) {
      toast.error("Category name must be 50 characters or fewer.");
      return;
    }
    const currentList = config.custom_visitor_categories || [];
    if (currentList.length >= 15) {
      toast.error("You can add up to 15 custom categories.");
      return;
    }
    if (
      currentList.some((c) => c.toLowerCase() === trimmed.toLowerCase()) ||
      STANDARD_CATEGORY_OPTIONS.some((c) => c.label.toLowerCase() === trimmed.toLowerCase() || c.id === trimmed.toLowerCase())
    ) {
      toast.error(`"${trimmed}" is already in your category list.`);
      return;
    }
    setConfig((prev) => ({
      ...prev,
      custom_visitor_categories: [...(prev.custom_visitor_categories || []), trimmed],
    }));
    setCustomCategoryInput("");
  };

  const handleRemoveCustomCategory = (catName: string) => {
    setConfig((prev) => ({
      ...prev,
      custom_visitor_categories: (prev.custom_visitor_categories || []).filter((c) => c !== catName),
    }));
  };

  const toggleStandardCategory = (catKey: string) => {
    setConfig((prev) => {
      const currentList = prev.enabled_default_categories || ["guest", "contractor", "vendor", "technician", "auditor", "consultant", "interviewee", "delivery"];
      const exists = currentList.includes(catKey);
      const nextList = exists
        ? currentList.filter((k) => k !== catKey)
        : [...currentList, catKey];
      return {
        ...prev,
        enabled_default_categories: nextList,
      };
    });
  };

  const applyCategoryPreset = (preset: "corporate" | "manufacturing" | "healthcare" | "campus") => {
    if (preset === "corporate") {
      setConfig((prev) => ({
        ...prev,
        enabled_default_categories: ["guest", "contractor", "vendor", "consultant", "interviewee", "delivery"],
      }));
      toast.success("Applied Corporate Office category preset.");
    } else if (preset === "manufacturing") {
      setConfig((prev) => ({
        ...prev,
        enabled_default_categories: ["contractor", "vendor", "technician", "auditor", "delivery"],
        custom_visitor_categories: Array.from(new Set([...(prev.custom_visitor_categories || []), "Safety Inspector"])),
      }));
      toast.success("Applied Manufacturing & Industrial category preset.");
    } else if (preset === "healthcare") {
      setConfig((prev) => ({
        ...prev,
        enabled_default_categories: ["guest", "contractor", "vendor", "technician", "auditor"],
        custom_visitor_categories: Array.from(new Set([...(prev.custom_visitor_categories || []), "Medical Rep"])),
      }));
      toast.success("Applied Healthcare category preset.");
    } else if (preset === "campus") {
      setConfig((prev) => ({
        ...prev,
        enabled_default_categories: ["guest", "contractor", "vendor", "auditor"],
        custom_visitor_categories: Array.from(new Set([...(prev.custom_visitor_categories || []), "Visiting Faculty"])),
      }));
      toast.success("Applied Campus / Education category preset.");
    }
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
    config.require_host !== currentConfig.require_host ||
    config.require_purpose !== currentConfig.require_purpose ||
    config.require_disclaimer !== currentConfig.require_disclaimer ||
    config.disclaimer_text !== currentConfig.disclaimer_text ||
    config.require_compliance_documents !== currentConfig.require_compliance_documents ||
    JSON.stringify(config.compliance_documents || []) !== JSON.stringify(currentConfig.compliance_documents || []) ||
    JSON.stringify(config.custom_id_types || []) !== JSON.stringify(currentConfig.custom_id_types || []) ||
    JSON.stringify(config.enabled_default_id_types || []) !== JSON.stringify(currentConfig.enabled_default_id_types || []) ||
    config.require_visitor_category !== currentConfig.require_visitor_category ||
    JSON.stringify(config.enabled_default_categories || []) !== JSON.stringify(currentConfig.enabled_default_categories || []) ||
    JSON.stringify(config.custom_visitor_categories || []) !== JSON.stringify(currentConfig.custom_visitor_categories || []) ||
    config.default_visitor_category !== currentConfig.default_visitor_category;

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
        className="flex items-center justify-between gap-3 px-3 py-2.5 transition-colors hover:bg-slate-50/80"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`flex size-7 shrink-0 items-center justify-center rounded-md ${
              item.is_recommended ? "bg-emerald-100/80 text-emerald-800" : "bg-slate-100 text-slate-600"
            }`}
          >
            <Icon className="size-3.5" />
          </div>
          <span className="text-xs font-semibold text-slate-900 truncate">
            {item.title}
          </span>
          {item.is_recommended && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 border border-emerald-200/60 px-1.5 py-0.2 text-[9px] font-bold text-emerald-700 tracking-wide uppercase">
              <Sparkles className="size-2.5" />
              Recommended
            </span>
          )}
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
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base font-bold">
            <ShieldAlert size={18} className="text-maroon" />
            Check-In Rules
          </CardTitle>
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
            Kiosk &amp; Receptionist
          </span>
        </div>
        <CardDescription className="text-xs">
          Set required and optional fields across all visitor check-in forms.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3.5 pt-1">
        {/* Recommended Core Security Standard Callout */}
        <div className="flex items-center gap-2.5 rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-950">
          <ShieldCheck className="size-4 shrink-0 text-emerald-700" />
          <p className="leading-snug">
            <strong>Recommended:</strong> Keep Photo, Phone, Email, and Company mandatory for identity verification.
          </p>
        </div>

        {/* 2-Column Responsive Grid for Mandate Items */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Column 1: Core Identity (Recommended) */}
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden shadow-2xs">
            <div className="border-b border-slate-100 bg-slate-50/80 px-3 py-1.5 flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wider">
                Core Identity
              </span>
              <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-100/70 px-1.5 py-0.2 rounded-full">
                Keep Mandatory
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {CORE_MANDATE_ITEMS.map(renderMandateItem)}
            </div>
          </div>

          {/* Column 2: Additional Requirements & Assets */}
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden shadow-2xs">
            <div className="border-b border-slate-100 bg-slate-50/80 px-3 py-1.5 flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wider">
                Additional Fields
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

        {/* Accepted Government ID Types & Regional Catalog */}
        <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-2xs space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-blue-100/80 text-blue-800">
                <FileText className="size-3.5" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  Accepted Government ID Types
                </p>
                <p className="text-[11px] text-slate-500">
                  Choose standard ID types and add country-specific documents (e.g. Green Card, Emirates ID).
                </p>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-2.5">
            {/* Quick Regional Presets */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-semibold text-slate-600">Regional presets:</span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyRegionalPreset("usa")}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  🇺🇸 US Standard
                </button>
                <button
                  type="button"
                  onClick={() => applyRegionalPreset("india")}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  🇮🇳 India Standard
                </button>
                <button
                  type="button"
                  onClick={() => applyRegionalPreset("uae")}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  🇦🇪 UAE Standard
                </button>
                <button
                  type="button"
                  onClick={() => applyRegionalPreset("global")}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  🌐 Global Standard
                </button>
              </div>
            </div>

            {/* Standard Types Checkboxes */}
            <div className="space-y-1.5 pt-0.5">
              <span className="text-[11px] font-semibold text-slate-700">Standard ID Types:</span>
              <div className="flex flex-wrap gap-4 pt-0.5 text-xs">
                {STANDARD_ID_OPTIONS.map((opt) => {
                  const isChecked = (config.enabled_default_id_types || ["aadhaar", "pan", "driving_license", "passport"]).includes(opt.id);
                  return (
                    <label key={opt.id} className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleStandardIdType(opt.id)}
                        className="rounded border-slate-300 text-maroon focus:ring-maroon size-3.5"
                      />
                      <span className="text-[11px] font-medium">{opt.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Custom ID Types Input & Chips */}
            <div className="space-y-1.5 pt-1">
              <span className="text-[11px] font-semibold text-slate-700">
                Custom ID Types ({(config.custom_id_types || []).length}/15):
              </span>

              {/* Tag Input */}
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={50}
                  value={customIdInput}
                  onChange={(e) => setCustomIdInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomIdType();
                    }
                  }}
                  placeholder="e.g. Green Card, State ID, Emirates ID"
                  className="h-8 flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-maroon focus:outline-none focus:ring-1 focus:ring-maroon"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddCustomIdType}
                  className="h-8 gap-1 text-xs"
                >
                  <Plus className="size-3" />
                  Add ID Type
                </Button>
              </div>

              {/* Chips */}
              {(config.custom_id_types || []).length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {config.custom_id_types!.map((customType) => (
                    <span
                      key={customType}
                      className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50/70 px-2 py-0.5 text-xs font-medium text-blue-900"
                    >
                      {customType}
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomIdType(customType)}
                        className="text-blue-500 hover:text-rose-600 transition-colors"
                        title="Remove ID type"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Visitor Categories & Role Classification Section */}
        <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-2xs space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-indigo-100 text-indigo-800">
                <Users className="size-3.5" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  Visitor Categories &amp; Role Classification
                </p>
                <p className="text-[11px] text-slate-500">
                  Classify visitors by purpose or role (Guest, Contractor, Vendor, Technician, etc.) and enforce selection on entry forms.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`text-[11px] font-semibold w-16 text-right ${
                  config.require_visitor_category ? "text-maroon font-bold" : "text-slate-400"
                }`}
              >
                {config.require_visitor_category ? "Mandatory *" : "Optional"}
              </span>

              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, require_visitor_category: true }))}
                  className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold transition-all ${
                    config.require_visitor_category
                      ? "bg-white text-maroon shadow-xs border border-slate-200/60 font-bold"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Mandatory *
                </button>
                <button
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, require_visitor_category: false }))}
                  className={`px-2.5 py-0.5 rounded-md text-[11px] font-medium transition-all ${
                    !config.require_visitor_category
                      ? "bg-white text-slate-800 shadow-xs border border-slate-200/60 font-semibold"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Optional
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-md border border-slate-100 bg-slate-50/60 p-2.5 space-y-2.5">
            {/* Quick Presets */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-200/80 pb-2">
              <span className="text-[11px] font-semibold text-slate-700 flex items-center gap-1">
                <Sparkles className="size-3 text-amber-500" />
                Industry Quick Presets:
              </span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyCategoryPreset("corporate")}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  🏢 Corporate
                </button>
                <button
                  type="button"
                  onClick={() => applyCategoryPreset("manufacturing")}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  🏭 Manufacturing
                </button>
                <button
                  type="button"
                  onClick={() => applyCategoryPreset("healthcare")}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  🏥 Healthcare
                </button>
                <button
                  type="button"
                  onClick={() => applyCategoryPreset("campus")}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  🎓 Campus
                </button>
              </div>
            </div>

            {/* Standard Categories Checkboxes */}
            <div className="space-y-1.5 pt-0.5">
              <span className="text-[11px] font-semibold text-slate-700">Standard Visitor Categories:</span>
              <div className="flex flex-wrap gap-4 pt-0.5 text-xs">
                {STANDARD_CATEGORY_OPTIONS.map((opt) => {
                  const isChecked = (config.enabled_default_categories || ["guest", "contractor", "vendor", "technician", "auditor", "consultant", "interviewee", "delivery"]).includes(opt.id);
                  return (
                    <label key={opt.id} className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleStandardCategory(opt.id)}
                        className="rounded border-slate-300 text-maroon focus:ring-maroon size-3.5"
                      />
                      <span className="text-[11px] font-medium">{opt.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Custom Categories Input & Chips */}
            <div className="space-y-1.5 pt-1">
              <span className="text-[11px] font-semibold text-slate-700">
                Custom Categories ({(config.custom_visitor_categories || []).length}/15):
              </span>

              {/* Tag Input */}
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={50}
                  value={customCategoryInput}
                  onChange={(e) => setCustomCategoryInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomCategory();
                    }
                  }}
                  placeholder="e.g. Board Member, Tenant, VIP, Safety Inspector"
                  className="h-8 flex-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-maroon focus:outline-none focus:ring-1 focus:ring-maroon"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddCustomCategory}
                  className="h-8 gap-1 text-xs"
                >
                  <Plus className="size-3" />
                  Add Category
                </Button>
              </div>

              {/* Chips */}
              {(config.custom_visitor_categories || []).length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {config.custom_visitor_categories!.map((customCat) => (
                    <span
                      key={customCat}
                      className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50/70 px-2 py-0.5 text-xs font-medium text-indigo-900"
                    >
                      {customCat}
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomCategory(customCat)}
                        className="text-indigo-500 hover:text-rose-600 transition-colors"
                        title="Remove category"
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Visitor Disclaimer & Agreement Section */}
        <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-2xs space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-amber-100 text-amber-800">
                <ShieldCheck className="size-3.5" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  Visitor Safety &amp; Policy Disclaimer
                </p>
                <p className="text-[11px] text-slate-500">
                  Require visitors to agree to terms or safety policies before check-in.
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
                  Disclaimer Text
                </label>
                <button
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, disclaimer_text: DEFAULT_DISCLAIMER_TEXT }))}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 transition-colors"
                >
                  <RotateCcw className="size-3" />
                  Reset default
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
              <div className="flex justify-end text-[10px] text-slate-400">
                <span>{(config.disclaimer_text || "").length}/1000 characters</span>
              </div>
            </div>
          )}
        </div>

        {/* Compliance & Entry Documents Section */}
        <div className="rounded-lg border border-slate-200 bg-white p-3 shadow-2xs space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-emerald-100/70 text-emerald-800">
                <FileCheck2 className="size-3.5" />
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-900">
                  Visitor Entry Documents (Permits, Insurance, NDAs)
                </p>
                <p className="text-[11px] text-slate-500">
                  Require document uploads before entry.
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
            <div className="pt-2 border-t border-slate-100 space-y-2.5">
              {/* Quick Presets */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-semibold text-slate-600">Quick presets:</span>
                <div className="flex flex-wrap gap-1.5">
                  {COMPLIANCE_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => addDocumentSlot(preset)}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-200/80 bg-emerald-50/60 px-2 py-0.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 transition-colors"
                    >
                      <Plus className="size-3" />
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Document Slots List */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wider">
                    Configured Documents ({(config.compliance_documents || []).length}/10)
                  </span>
                  {(config.compliance_documents || []).length < 10 && (
                    <button
                      type="button"
                      onClick={() => addDocumentSlot()}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-maroon hover:text-maroon-dark transition-colors"
                    >
                      <Plus className="size-3.5" />
                      Add Document
                    </button>
                  )}
                </div>

                {(!config.compliance_documents || config.compliance_documents.length === 0) ? (
                  <div className="rounded-lg border border-dashed border-slate-200 p-2.5 text-center text-xs text-slate-400">
                    No documents configured. Click a preset above or &ldquo;Add Document&rdquo;.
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
                            {/* Clear Segmented Control */}
                            <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
                              <button
                                type="button"
                                onClick={() => updateDocumentSlot(slot.id, { is_mandatory: true })}
                                className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold transition-all ${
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
                                className={`px-2.5 py-0.5 rounded-md text-[11px] font-medium transition-all ${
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
                              placeholder="e.g. Work Permit"
                              className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:border-maroon focus:outline-none focus:ring-1 focus:ring-maroon"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                              Instruction (Optional)
                            </label>
                            <input
                              type="text"
                              maxLength={255}
                              value={slot.description || ""}
                              onChange={(e) => updateDocumentSlot(slot.id, { description: e.target.value })}
                              placeholder="e.g. Valid contractor pass"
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
              ? "You have unsaved changes."
              : "All settings are up to date."}
          </p>
          <Button
            type="button"
            onClick={handleSave}
            disabled={isUpdating || !hasChanges}
            className="bg-maroon hover:bg-maroon-dark text-white gap-2 h-8 text-xs font-semibold px-4"
          >
            {isUpdating ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Save size={14} />
            )}
            Save Changes
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
