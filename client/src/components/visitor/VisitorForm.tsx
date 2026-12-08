import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import z from "zod";
import { motion, AnimatePresence } from "framer-motion";
import {
  Building2,
  User,
  Laptop,
  Car,
  ArrowRight,
  ArrowLeft,
  Check,
  MapPin,
  FileText,
  FileCheck2,
  Upload,
  X,
  QrCode,
  Loader2,
} from "lucide-react";
// import { format } from "date-fns"
import { Button } from "../ui/button";
import { CustomInputField } from "../form/FormFields";
import { PlatformTermsConsent, PLATFORM_TERMS_VERSION } from "./PlatformTermsConsent";
// import { Calendar } from "@/components/ui/calendar"
import {
  useVisitorCheckInMutation,
  useVisitorSendOtpMutation,
  useVisitorVerifyOtpMutation,
  useGetPublicCheckInBranchesQuery,
  useSearchPublicBranchHostsQuery,
  type ExistingVisitorProfile,
} from "@/lib/features/visitor-check-in/visitorApi";
import type { LucideIcon } from "lucide-react";
import { visitorSchema } from "@/schema/visitorSchema";
import EmployeeSearchSelect from "../EmployeeSearchSelect";
import OTPVerification from "../OTPVerification";
import { useSelector } from "react-redux";
import { selectUser } from "@/lib/features/auth/authSlice";
import { notify as toast } from "@/lib/utils/toasts";
import type { SearchEmployee } from "@/lib/features/employee/employeeApi";
import type { CheckInFormConfig } from "@/lib/features/platform/platformApi";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { compressImageFile } from "@/lib/utils/imageCompressor";

type VisitorFormValues = z.infer<typeof visitorSchema>;
//
interface SectionHeaderItem {
  icon: LucideIcon;
  heading: string;
  color: string;
  description?: string;
}

interface VisitorFormProps {
  slug: string;
  setPhase: React.Dispatch<
    React.SetStateAction<"qr" | "camera" | "form" | "done">
  >;
  capturedImage: string | null;
  capturedFile: File | null;
  checkinConfig?: CheckInFormConfig | null;
}

// ─── Section header ────────────────────────────────────────────────────────────
function SectionHeader({ icon, heading, description }: SectionHeaderItem) {
  const Icon = icon;
  return (
    <div className="mb-4 flex items-start gap-3">
      <div
        className={`flex h-10 w-10 md:w-10 items-center justify-center rounded-full bg-maroon shadow-lg`}
      >
        <Icon className="h-4 w-4 text-white" />
      </div>
      <div>
        <h3 className="text-base font-semibold text-foreground md:text-lg">
          {heading}
        </h3>
        {description && (
          <p className="text-xs text-muted-foreground md:text-sm">{description}</p>
        )}
      </div>
    </div>
  );
}

const steps = [
  { title: "Location & host", subtitle: "Choose branch, gate, and host" },
  { title: "Personal", subtitle: "Your contact information" },
  { title: "Company", subtitle: "Organization details" },
  { title: "Additional", subtitle: "ID proof, laptop & vehicle info" },
];

const STANDARD_CATEGORY_LABELS: Record<string, string> = {
  guest: "Guest",
  contractor: "Contractor",
  vendor: "Vendor",
  technician: "Technician",
  auditor: "Auditor",
  consultant: "Consultant",
  interviewee: "Interview Candidate",
  delivery: "Delivery",
};

// ─── Main form ─────────────────────────────────────────────────────────────────
export default function VisitorForm({
  slug,
  setPhase,
  // capturedImage,
  capturedFile,
  checkinConfig,
}: VisitorFormProps) {
  const user = useSelector(selectUser);
  const [step, setStep] = useState(-1);
  const [visitorType, setVisitorType] = useState<"new" | "returning" | null>(null);
  const [branchId, setBranchId] = useState("");
  const [gateId, setGateId] = useState("");
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [selectedEmployee, setSelectedEmployee] = useState<SearchEmployee | null>(null);
  const [isOtherHost, setIsOtherHost] = useState(false);
  const [debounced, setDebounced] = useState("");
  // Visitor Email OTP
  const [visitorOtp, setVisitorOtp] = useState(["", "", "", "", "", ""]);
  const [visitorOtpSent, setVisitorOtpSent] = useState(false);
  const [visitorEmailVerified, setVisitorEmailVerified] = useState(false);
  const [returningVisitorFound, setReturningVisitorFound] = useState(false);
  const [existingVisitor, setExistingVisitor] = useState<ExistingVisitorProfile | null>(null);
  const [returningProfileConfirmed, setReturningProfileConfirmed] = useState(false);
  const [updateReturningProfile, setUpdateReturningProfile] = useState(false);
  const [visitorResendLoading, setVisitorResendLoading] = useState(false);
  const [visitorResendTimer, setVisitorResendTimer] = useState(30);
  const submitLock = useRef(false);
  const isReturningLookup = visitorType === "returning";
  const isReturningProfileFlow = visitorType === "returning" && returningVisitorFound;

  // ID Document state
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docPreview, setDocPreview] = useState<string | null>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  // Compliance Documents state
  const [complianceFiles, setComplianceFiles] = useState<Record<string, File>>({});
  const [compliancePreviews, setCompliancePreviews] = useState<Record<string, string>>({});
  const complianceInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const {
    register,
    handleSubmit,
    reset,
    control,
    getValues,
    trigger,
    setValue,
    formState: { isSubmitting, errors },
  } = useForm<VisitorFormValues>({
    resolver: zodResolver(visitorSchema),
    defaultValues: {
      first_name: "",
      last_name: "",
      phone: "",
      email: "",
      position: "",
      company: "",
      visitor_category: "guest",
      purpose: "",
      is_laptop: false,
      make: "",
      model: "",
      serial_no: "",
      has_no_laptop: false,
      is_vehicle: false,
      vehicle_no: "",
      has_no_vehicle: false,
      is_individual: false,
      has_no_company: false,
      id_document_type: "none",
      id_document_name: "",
      id_document_number: "",
      employee_id: "",
      other_person_name: "",
      other_person_phone: "",
      other_person_email: "",
      // department_id: "",
    },
    mode: "onChange",
  });

  const hasLaptop = useWatch({ control, name: "is_laptop" });
  const hasNoLaptop = useWatch({ control, name: "has_no_laptop" });
  const hasVehicle = useWatch({ control, name: "is_vehicle" });
  const hasNoVehicle = useWatch({ control, name: "has_no_vehicle" });
  const isIndividual = useWatch({ control, name: "is_individual" });
  const idDocType = useWatch({ control, name: "id_document_type" });
  const idDocName = useWatch({ control, name: "id_document_name" });
  const platformTermsAccepted = useWatch({ control, name: "platform_terms_accepted" });
  const isIdDocRequired = Boolean(checkinConfig?.require_id_document || checkinConfig?.require_id_document_upload);
  const isDocUploadRequired = Boolean(checkinConfig?.require_id_document_upload);
  const hasIdDoc = Boolean(isIdDocRequired || (idDocType && idDocType !== "none"));
  const enabledDefaultTypes = checkinConfig?.enabled_default_id_types ?? ["aadhaar", "pan", "driving_license", "passport"];
  const customIdTypes = checkinConfig?.custom_id_types ?? [];
  const isCustomSelected = idDocType === "other" && Boolean(idDocName && customIdTypes.includes(idDocName));
  const isGenericOther = idDocType === "other" && !isCustomSelected;
  const currentSelectValue = isCustomSelected ? `custom:${idDocName}` : (idDocType || "none");
  const visitorEmail = useWatch({ control, name: "email" });

  const handleDocFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;

    let file = rawFile;
    if (rawFile.type.startsWith("image/")) {
      file = await compressImageFile(rawFile);
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Document file must be 5 MB or smaller");
      return;
    }
    setDocFile(file);
    if (file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = () => setDocPreview(reader.result as string);
      reader.readAsDataURL(file);
    } else {
      setDocPreview("pdf");
    }
  };

  const handleComplianceFileChange = async (docId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;

    let file = rawFile;
    if (rawFile.type.startsWith("image/")) {
      file = await compressImageFile(rawFile);
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Compliance document file must be 5 MB or smaller");
      return;
    }

    setComplianceFiles((prev) => ({ ...prev, [docId]: file }));
    if (file.type.startsWith("image/")) {
      const reader = new FileReader();
      reader.onload = () => {
        setCompliancePreviews((prev) => ({ ...prev, [docId]: reader.result as string }));
      };
      reader.readAsDataURL(file);
    } else {
      setCompliancePreviews((prev) => ({ ...prev, [docId]: "pdf" }));
    }
  };

  const handleRemoveComplianceFile = (docId: string) => {
    setComplianceFiles((prev) => {
      const next = { ...prev };
      delete next[docId];
      return next;
    });
    setCompliancePreviews((prev) => {
      const next = { ...prev };
      delete next[docId];
      return next;
    });
    if (complianceInputRefs.current[docId]) {
      complianceInputRefs.current[docId]!.value = "";
    }
  };
  // const watchedDepartment = watch("department_id");

  const { data: branchResponse, isLoading: branchesLoading, isError: branchesError } =
    useGetPublicCheckInBranchesQuery(slug);
  const branches = branchResponse?.data ?? [];
  const currentBranch = branches.find((branch) => branch.id === branchId);
  const gates = currentBranch?.gates ?? [];
  const { data, isLoading } = useSearchPublicBranchHostsQuery({
    search: debounced.trim(),
    slug,
    branchId,
  }, {
    skip: !branchId || debounced.trim().length < 2,
  });

  //   console.log(data);

  const employees = data?.data || [];
  const otherBranches = useMemo(
    () => branches.filter((branch) => branch.id !== branchId).map((branch) => branch.name),
    [branches, branchId],
  );

  useEffect(() => {
    if (branches.length && !branches.some((branch) => branch.id === branchId)) {
      setBranchId(branches[0].id);
    }
  }, [branchId, branches]);

  useEffect(() => {
    if (gates.length && !gates.some((gate) => gate.id === gateId)) {
      setGateId(gates[0].id);
    } else if (!gates.length && gateId) {
      setGateId("");
    }
  }, [gateId, gates]);

  useEffect(() => {
    if (isIdDocRequired) {
      if (!getValues("id_document_type") || getValues("id_document_type") === "none") {
        setValue("id_document_type", "aadhaar");
      }
    }
  }, [isIdDocRequired, setValue, getValues]);

  useEffect(() => {
    if (checkinConfig?.require_laptop && !getValues("has_no_laptop")) {
      setValue("is_laptop", true);
    }
    if (checkinConfig?.require_vehicle && !getValues("has_no_vehicle")) {
      setValue("is_vehicle", true);
    }
  }, [checkinConfig?.require_laptop, checkinConfig?.require_vehicle, setValue, getValues]);

  const [checkInVisitor, { isLoading: isCheckingIn }] = useVisitorCheckInMutation();
  const [sendVisitorOtp, { isLoading: sendVisitorOtpLoading }] =
    useVisitorSendOtpMutation();
  const [verifyVisitorOtp, { isLoading: verifyVisitorOtpLoading }] =
    useVisitorVerifyOtpMutation();

  useEffect(() => {
    if (selectedEmployee || isOtherHost) return;

    const timer = setTimeout(() => {
      setDebounced(employeeSearch);
    }, 300);

    return () => clearTimeout(timer);
  }, [employeeSearch, selectedEmployee, isOtherHost]);
  // ── Navigation ────────────────────────────────────────────────────────────
  const nextStep = async () => {
    if (step === 0) {
      if (!branchId) {
        toast.error("Choose the branch where you are checking in.");
        return;
      }
      if (gates.length > 0 && !gateId) {
        toast.error("Choose the gate where you are checking in.");
        return;
      }
    }

    const isCompanyRequired = checkinConfig?.require_company !== false;
    const isEmailRequired = checkinConfig?.require_email !== false;
    const isPhoneRequired = checkinConfig?.require_phone !== false;
    const isHostRequired = checkinConfig?.require_host !== false;
    const isPurposeRequired = checkinConfig?.require_purpose !== false;

    const fieldMap: Record<number, (keyof VisitorFormValues)[]> = {
      0: [
        ...(isHostRequired ? ["employee_id" as const] : []),
        ...(isPurposeRequired ? ["purpose" as const] : []),
        ...(isOtherHost ? (["other_person_name", "other_person_phone", "other_person_email"] as const) : []),
      ],
      1: isReturningLookup
        ? ["email"]
        : [
            "first_name",
            "last_name",
            ...(isPhoneRequired ? ["phone" as const] : []),
            ...(isEmailRequired ? ["email" as const] : []),
          ],
      2: isReturningProfileFlow
        ? [
            "first_name",
            "last_name",
            ...(isPhoneRequired ? ["phone" as const] : []),
            ...(isCompanyRequired ? ["company" as const] : []),
          ]
        : [...(isCompanyRequired ? ["company" as const] : [])],
    };

    const fields = fieldMap[step];
    if (fields) {
      const valid = await trigger(fields);
      if (!valid) return;
    }

    if (step === 0) {
      if (isHostRequired && !getValues("employee_id")?.trim()) {
        toast.error("Please select whom you are meeting.");
        return;
      }
      if (isPurposeRequired && !getValues("purpose")?.trim()) {
        toast.error("Purpose of visit is required.");
        return;
      }
    }

    if (step === 1 && !isReturningLookup && isPhoneRequired) {
      if (!getValues("phone")?.trim()) {
        toast.error("Phone number is required.");
        return;
      }
    }

    if (step === 1 && isEmailRequired) {
      if (!getValues("email")?.trim()) {
        toast.error("Email address is required.");
        return;
      }
      if (!visitorEmailVerified) {
        toast.error("Verify your email before continuing.");
        return;
      }
    }

    if (step === 2 && isCompanyRequired) {
      if (!getValues("company")?.trim()) {
        toast.error("Company name is required.");
        return;
      }
    }

    if (step === 2 && checkinConfig?.require_visitor_category) {
      if (!getValues("visitor_category")?.trim()) {
        toast.error("Visitor category is required.");
        return;
      }
    }

    if (step === 1 && isReturningProfileFlow && !returningProfileConfirmed) {
      toast.error("Confirm that the saved visitor profile belongs to you before continuing.");
      return;
    }

    if (step === 1 && isReturningProfileFlow && existingVisitor) {
      setValue("first_name", existingVisitor.first_name, { shouldValidate: true });
      setValue("last_name", existingVisitor.last_name, { shouldValidate: true });
      setValue("phone", existingVisitor.phone, { shouldValidate: true });
      setValue("position", existingVisitor.position || "", { shouldValidate: true });
      setValue("company", existingVisitor.company || "", { shouldValidate: true });
      if (existingVisitor.id_document_type) {
        setValue("id_document_type", existingVisitor.id_document_type as "none" | "passport" | "aadhaar" | "pan" | "driving_license" | "other", { shouldValidate: true });
      }
      if (existingVisitor.id_document_name) {
        setValue("id_document_name", existingVisitor.id_document_name, { shouldValidate: true });
      }
      if (existingVisitor.id_document_number) {
        setValue("id_document_number", existingVisitor.id_document_number, { shouldValidate: true });
      }
      if ((existingVisitor as any).visitor_category) {
        setValue("visitor_category", (existingVisitor as any).visitor_category, { shouldValidate: true });
      }
      setStep(2);
      return;
    }

    setStep((p) => p + 1);
  };

  const prevStep = () => setStep((p) => Math.max(p - 1, 0));

  // ── Submit — invoked ONLY by the final button's onClick ───────────────────
  const onSubmit = async (data: VisitorFormValues) => {
    if (submitLock.current || isCheckingIn) return;
    const isPhoneRequired = checkinConfig?.require_phone !== false;
    if (isPhoneRequired && !data.phone?.trim()) {
      toast.error("Phone number is required by organization policy.");
      return;
    }
    const isEmailRequired = checkinConfig?.require_email !== false;
    if (isEmailRequired && !visitorEmailVerified) {
      toast.error("Verify the visitor’s email before completing check-in.");
      return;
    }
    const isPhotoRequired = checkinConfig?.require_visitor_photo !== false;
    if (isPhotoRequired && !capturedFile) {
      toast.error("A visitor photo is required. Please capture a live photo to continue.");
      setPhase("camera");
      return;
    }
    const isCompanyRequired = checkinConfig?.require_company !== false;
    if (isCompanyRequired && !data.company?.trim()) {
      toast.error("Company name is required by organization policy.");
      return;
    }
    const isHostRequired = checkinConfig?.require_host !== false;
    if (isHostRequired && !data.employee_id) {
      toast.error("Please select whom to meet.");
      return;
    }
    const isPurposeRequired = checkinConfig?.require_purpose !== false;
    if (isPurposeRequired && !data.purpose?.trim()) {
      toast.error("Purpose of meeting is required by organization policy.");
      return;
    }
    const hasSavedDocOnFile = Boolean(
      existingVisitor?.id_document_url &&
      data.id_document_type &&
      data.id_document_type === existingVisitor.id_document_type
    );
    if (isIdDocRequired) {
      if (!data.id_document_type || data.id_document_type === "none" || !data.id_document_number?.trim() || (data.id_document_type === "other" && !data.id_document_name?.trim())) {
        toast.error("An ID document (type, name, and number) is required by organization policy.");
        return;
      }
    }
    if (isDocUploadRequired) {
      if (!docFile && !hasSavedDocOnFile) {
        toast.error("Please upload or take a photo of your ID document.");
        return;
      }
    }
    if (data.id_document_type === "other" && !data.id_document_name?.trim()) {
      toast.error("Enter the document name for the other ID proof.");
      return;
    }
    if (isReturningProfileFlow && existingVisitor?.id_document_type && data.id_document_type === existingVisitor.id_document_type) {
      if (existingVisitor.id_document_number && data.id_document_number?.trim() !== existingVisitor.id_document_number.trim()) {
        toast.error(`A different ${existingVisitor.id_document_type.toUpperCase()} number is already registered for this profile. If carrying an alternate ID, select a different document type.`);
        return;
      }
    }
    if (checkinConfig?.require_laptop) {
      const laptopProvided = Boolean(data.is_laptop && data.serial_no?.trim());
      if (!laptopProvided && !data.has_no_laptop) {
        toast.error("Please provide laptop serial number or confirm you are not carrying one.");
        return;
      }
    }
    if (checkinConfig?.require_vehicle) {
      const vehicleProvided = Boolean(data.is_vehicle && data.vehicle_no?.trim());
      if (!vehicleProvided && !data.has_no_vehicle) {
        toast.error("Please provide vehicle registration number or confirm you brought no vehicle.");
        return;
      }
    }
    if (checkinConfig?.require_disclaimer && !data.disclaimer_accepted) {
      toast.error("Please review and accept the visitor declaration and safety policy before check-in.");
      return;
    }
    if (!data.platform_terms_accepted) {
      toast.error("Please read and accept Visit MI's Terms & Conditions before check-in.");
      return;
    }
    if (checkinConfig?.require_compliance_documents && checkinConfig.compliance_documents?.length) {
      for (const slot of checkinConfig.compliance_documents) {
        if (slot.is_mandatory) {
          const hasNewUpload = Boolean(complianceFiles[slot.id]);
          const hasExisting = Boolean(existingVisitor?.compliance_documents?.some((d) => (d.document_id === slot.id || d.id === slot.id) && d.file_url));
          if (!hasNewUpload && !hasExisting) {
            toast.error(`Please upload the required compliance document: ${slot.name}`);
            return;
          }
        }
      }
    }
    submitLock.current = true;
    try {
      if (!slug) {
        toast.error("This organization check-in link is unavailable. Ask reception for help.");
        return;
      }

      const loggedin_user = user
        ? {
            id: user.id,
            first_name: user.first_name ?? "",
            last_name: user.last_name ?? "",
            email: user.email ?? "",
            phone: user.phone ?? "",
            organization_id: user.organization_id ?? null,
          }
        : "";

      const formData = new FormData();

      // Basic details
      formData.append("first_name", data.first_name);
      formData.append("last_name", data.last_name);
      formData.append("email", data.email);
      formData.append("phone", data.phone);
      formData.append("branch_id", branchId);
      if (gateId) formData.append("gate_id", gateId);
      formData.append("company", data.company || "");
      formData.append("position", data.position || "");
      formData.append("purpose", data.purpose || "");
      formData.append("visitor_category", data.visitor_category || checkinConfig?.default_visitor_category || "guest");

      formData.append(
        "loggedin_user",
        typeof loggedin_user === "string" ? "" : JSON.stringify(loggedin_user),
      );

      // Employee
      formData.append("employee_id", data.employee_id || "");
      if (isOtherHost) {
        formData.append("other_person_name", data.other_person_name?.trim() || "");
        formData.append("other_person_phone", data.other_person_phone?.trim() || "");
        formData.append("other_person_email", data.other_person_email?.trim() || "");
      }

      // Photo file
      if (capturedFile) {
        formData.append("visitor_photo", capturedFile);
      }

      // ── Laptop Logic ─────────────────────────────
      const hasLaptopDetails =
        !data.has_no_laptop &&
        (Boolean(data.is_laptop) || !!data.make?.trim() || !!data.model?.trim() || !!data.serial_no?.trim());

      formData.append("is_laptop", String(hasLaptopDetails));
      formData.append("has_no_laptop", String(Boolean(data.has_no_laptop)));

      if (hasLaptopDetails) {
        formData.append("make", data.make?.trim() || "");
        formData.append("model", data.model?.trim() || "");
        formData.append("serial_no", data.serial_no?.trim() || "");
      } else {
        formData.append("make", "");
        formData.append("model", "");
        formData.append("serial_no", "");
      }

      // ── Vehicle Logic ────────────────────────────
      const hasVehicleDetails = !data.has_no_vehicle && Boolean(data.is_vehicle && data.vehicle_no?.trim());

      formData.append("is_vehicle", String(hasVehicleDetails));
      formData.append("has_no_vehicle", String(Boolean(data.has_no_vehicle)));
      formData.append("has_no_company", String(Boolean(data.is_individual || data.has_no_company)));

      if (hasVehicleDetails) {
        formData.append("vehicle_no", (data.vehicle_no ?? "").trim());
      } else {
        formData.append("vehicle_no", "");
      }

      // ── Identity Document Logic ─────────────────
      if (data.id_document_type && data.id_document_type !== "none") {
        formData.append("id_document_type", data.id_document_type);
        if (data.id_document_name?.trim()) {
          formData.append("id_document_name", data.id_document_name.trim());
        }
        formData.append("id_document_number", data.id_document_number?.trim() || "");
        if (docFile) {
          formData.append("id_document_photo", docFile);
        }
      }

      // ── Compliance Documents Logic ───────────────
      if (checkinConfig?.require_compliance_documents && checkinConfig.compliance_documents?.length) {
        Object.entries(complianceFiles).forEach(([docId, file]) => {
          if (file) {
            formData.append(`compliance_file_${docId}`, file);
          }
        });
        if (existingVisitor?.compliance_documents?.length) {
          const retainedDocs = existingVisitor.compliance_documents.filter((d) => !complianceFiles[d.document_id || d.id!]);
          if (retainedDocs.length > 0) {
            formData.append("existing_compliance_documents", JSON.stringify(retainedDocs));
          }
        }
      }

      formData.append(
        "disclaimer_accepted",
        String(Boolean(data.disclaimer_accepted)),
      );
      formData.append(
        "platform_terms_accepted",
        String(Boolean(data.platform_terms_accepted)),
      );
      formData.append("platform_terms_version", PLATFORM_TERMS_VERSION);
      formData.append(
        "update_visitor_profile",
        String(visitorType === "new" || (returningVisitorFound && updateReturningProfile)),
      );
      const result = await checkInVisitor({ slug, formData }).unwrap();
      const profileUpdated = Boolean(
        (result.data as { visitor_profile_updated?: boolean } | undefined)?.visitor_profile_updated,
      );
      if (profileUpdated) toast.success("Your saved visitor profile was updated.");

      reset();
      setComplianceFiles({});
      setCompliancePreviews({});
      setDocFile(null);
      setDocPreview(null);
      setStep(-1);
      setVisitorType(null);
      setVisitorEmailVerified(false);
      setReturningVisitorFound(false);
      setExistingVisitor(null);
      setReturningProfileConfirmed(false);
      setUpdateReturningProfile(false);
      setPhase("done");
    } catch (error) {
      const err = error as { status?: unknown; data?: { message?: string } } | undefined;
      const status = err?.status;
      const message = String(err?.data?.message ?? "");

      if (status === 413 || message.toLowerCase().includes("too large") || message.toLowerCase().includes("5 mb")) {
        toast.error("Uploaded document or photo exceeds the allowed size limit (5 MB). Please choose a smaller file.");
        return;
      }

      if (message.toLowerCase().includes("email verification expired")) {
        setVisitorEmailVerified(false);
        setVisitorOtpSent(false);
        setVisitorOtp(["", "", "", "", "", ""]);
        setVisitorResendTimer(0);
        setStep(1);
        toast.error(`${message} Your entered details and photo are still here.`);
        return;
      }
      toast.error(message || "Unable to complete check-in. Verify the details and try again.");
    } finally {
      submitLock.current = false;
    }
  };

  const handleSendVisitorOtp = async () => {
    const email = getValues("email");

    if (!email) return;

    try {
      await sendVisitorOtp({
        email,
        slug,
      }).unwrap();

      setVisitorOtpSent(true);
      setVisitorResendTimer(30);
      toast.success("Verification code sent. Check your inbox and spam folder.");
    } catch {
      toast.error("Could not send a verification code. Check your email address and try again.");
    }
  };

  const handleVerifyVisitorOtp = async () => {
    const email = getValues("email");

    if (!email) return;

    try {
      const lookupExistingProfile = visitorType === "returning";
      const result = await verifyVisitorOtp({
        email,
        otp: visitorOtp.join(""),
        slug,
        lookup_existing_profile: lookupExistingProfile,
      }).unwrap();
      const saved = lookupExistingProfile ? (result.data?.existingVisitor ?? null) : null;
      if (lookupExistingProfile) {
        if (!saved) {
          setVisitorType("new");
          toast.success("No saved profile was found. Continue by entering your details.");
        }
      }
      // Equipment and vehicle declarations apply to this visit; a previous
      // check-in's choices must never silently carry over.
      setValue("is_laptop", false);
      setValue("has_no_laptop", false);
      setValue("make", "");
      setValue("model", "");
      setValue("serial_no", "");
      setValue("is_vehicle", false);
      setValue("has_no_vehicle", false);
      setValue("vehicle_no", "");
      setValue("is_individual", false);
      setValue("has_no_company", false);
      setExistingVisitor(saved || null);
      if (lookupExistingProfile && saved) {
        if (saved.id_document_type) {
          setValue("id_document_type", saved.id_document_type as "none" | "passport" | "aadhaar" | "pan" | "driving_license", { shouldValidate: true });
        }
        if (saved.id_document_number) {
          setValue("id_document_number", saved.id_document_number, { shouldValidate: true });
        }
      }
      // Require explicit confirmation before revealing saved details on the next step when returning.
      setReturningProfileConfirmed(false);
      setUpdateReturningProfile(false);
      setReturningVisitorFound(lookupExistingProfile && Boolean(saved));
      setVisitorEmailVerified(true);
      if (lookupExistingProfile && saved) {
        toast.success("Email verified. Confirm the matching profile to continue.");
      } else {
        toast.success("Email verified.");
      }
    } catch {
      toast.error("The code is invalid or expired. Check it or request a new code.");
    }
  };

  const handleResendVisitorOtp = async () => {
    const email = getValues("email");

    if (!email) return;

    try {
      setVisitorResendLoading(true);

      await sendVisitorOtp({
        email,
        slug,
      }).unwrap();

      setVisitorOtp(["", "", "", "", "", ""]);
      setVisitorResendTimer(30);
      toast.success("A new verification code has been sent.");

      // const firstInput = document.getElementById("otp-0") as HTMLInputElement;

      // firstInput?.focus();
    } catch {
      toast.error("Could not resend the code. Please try again.");
    } finally {
      setVisitorResendLoading(false);
    }
  };

  useEffect(() => {
    let interval: NodeJS.Timeout;

    if (visitorOtpSent && visitorResendTimer > 0) {
      interval = setInterval(() => {
        setVisitorResendTimer((prev) => prev - 1);
      }, 1000);
    }

    return () => clearInterval(interval);
  }, [visitorOtpSent, visitorResendTimer]);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <form
        className="flex flex-col"
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
        }}
      >
        <div className="flex items-start justify-center">
          <AnimatePresence mode="wait">
            {step === -1 && (
              <motion.div
                key="visitor-type"
                initial={{ opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -40 }}
                transition={{ duration: 0.25 }}
                className="w-full rounded-xl border bg-card p-4 shadow-sm md:p-6"
              >
                <SectionHeader
                  icon={User}
                  heading="Welcome"
                  description="Have you visited this organization before?"
                  color="bg-gradient-to-br from-[#8b1a30] to-[#6b1223]"
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => { setVisitorType("new"); setStep(0); }}
                    className="rounded-lg border p-4 text-left transition hover:border-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <strong className="block">I’m a new visitor</strong>
                    <span className="mt-1 block text-sm text-muted-foreground">Enter your details for your first visit.</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setVisitorType("returning"); setStep(0); }}
                    className="rounded-lg border p-4 text-left transition hover:border-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <strong className="block">I’ve visited before</strong>
                    <span className="mt-1 block text-sm text-muted-foreground">Verify your email to fill in your saved details.</span>
                  </button>
                </div>
              </motion.div>
            )}
            {/* STEP 0 — Whom to Meet */}
            {step === 0 && (
              <motion.div
                key="step-0"
                initial={{ opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -40 }}
                transition={{ duration: 0.25 }}
                className="
    w-full
    rounded-xl border bg-card
    p-4 md:p-6
    shadow-sm
"
              >
                <SectionHeader
                  icon={MapPin}
                  heading="Whom to Meet & Purpose"
                  description="Select the visit location and host"
                  color="bg-gradient-to-br from-[#8b1a30] to-[#6b1223]"
                />

                <div className="mb-4 grid gap-3 sm:grid-cols-2">
                  {branches.length > 0 ? <div className="space-y-1.5">
                    <label className="text-sm font-medium">Branch <span className="text-destructive">*</span></label>
                    <SearchableSelect
                      value={branchId}
                      options={branches.map((branch) => ({
                        value: branch.id,
                        label: branch.name,
                        description: [branch.city, branch.state].filter(Boolean).join(", ") || undefined,
                      }))}
                      onValueChange={(value) => {
                        setBranchId(value);
                        setGateId("");
                        setSelectedEmployee(null);
                        setEmployeeSearch("");
                        setDebounced("");
                        setValue("employee_id", "", { shouldValidate: true });
                      }}
                      placeholder={branchesLoading ? "Loading branches…" : "Choose a branch"}
                      searchPlaceholder="Search branches…"
                      emptyMessage="No active branches are available."
                      ariaLabel="Choose check-in branch"
                      disabled={branchesLoading || branches.length === 0}
                    />
                    {branchesError && <p role="alert" className="text-xs text-destructive">Could not load branches. Refresh this page or ask reception for help.</p>}
                  </div> : branchesError ? <p role="alert" className="text-sm text-destructive sm:col-span-2">Could not load branches. Refresh this page or ask reception for help.</p> : !branchesLoading ? <p role="alert" className="text-sm text-destructive sm:col-span-2">This organization has no active branches set up for check-in yet.</p> : null}
                  {gates.length > 0 && <div className="space-y-1.5">
                    <label className="text-sm font-medium">Gate {gates.length > 0 && <span className="text-destructive">*</span>}</label>
                    <SearchableSelect
                      value={gateId}
                      options={gates.map((gate) => ({ value: gate.id, label: gate.name }))}
                      onValueChange={setGateId}
                      placeholder={gates.length ? "Choose a gate" : "No gates configured"}
                      searchPlaceholder="Search gates…"
                      emptyMessage="No active gates are available for this branch."
                      ariaLabel="Choose check-in gate"
                      disabled={!branchId || gates.length === 0}
                    />
                  </div>}
                </div>

                <div className="grid gap-3 sm:grid-cols-2 sm:items-start">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium">
                      {checkinConfig?.require_host !== false ? "Host" : "Host (Optional)"}{" "}
                      {checkinConfig?.require_host !== false && <span className="text-destructive">*</span>}
                    </label>
                    <EmployeeSearchSelect<VisitorFormValues>
                      employees={employees}
                      isLoading={isLoading}
                      setValue={setValue}
                      employeeSearch={employeeSearch}
                      setEmployeeSearch={setEmployeeSearch}
                      selectedEmployee={selectedEmployee}
                      setSelectedEmployee={setSelectedEmployee}
                      selectedOther={isOtherHost}
                      debounced={debounced}
                      setDebounced={setDebounced}
                      errorMsg={errors?.employee_id?.message ?? null}
                      onSelectOther={setIsOtherHost}
                      placeholder="Search by name or email"
                      branchName={currentBranch?.name}
                      otherBranches={otherBranches}
                    />
                  </div>
                  <CustomInputField<VisitorFormValues>
                    name="purpose"
                    label={checkinConfig?.require_purpose !== false ? "Purpose of visit" : "Purpose of visit (Optional)"}
                    placeholder="e.g. Project meeting"
                    control={control}
                    required={checkinConfig?.require_purpose !== false}
                  />
                </div>
                {isOtherHost && (
                  <div className="mt-4 rounded-lg border border-amber-200/70 bg-amber-50/40 p-3.5">
                    <div className="mb-2.5">
                      <p className="text-xs font-semibold text-gray-800">
                        Host Details <span className="font-normal text-muted-foreground">(Person you are meeting)</span>
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Please enter the contact details of the host or employee at this organization you are visiting.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <CustomInputField<VisitorFormValues>
                        name="other_person_name"
                        label="Host / Person to Meet"
                        placeholder="Enter host's full name"
                        control={control}
                        required={true}
                        rules={{ required: "Enter the name of the person you are meeting." }}
                      />
                      <CustomInputField<VisitorFormValues>
                        name="other_person_phone"
                        label="Host Phone"
                        placeholder="Enter host's phone number"
                        type="tel"
                        control={control}
                        required={true}
                        rules={{ required: "Enter the person's phone number." }}
                      />
                      <CustomInputField<VisitorFormValues>
                        name="other_person_email"
                        label="Host Email"
                        placeholder="Enter host's email (optional)"
                        type="email"
                        control={control}
                        required={false}
                        rules={{
                          pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "Enter a valid email address." },
                        }}
                      />
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {/* STEP 1 — Personal */}
            {step === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -40 }}
                transition={{ duration: 0.25 }}
                className="
    w-full
    rounded-xl border bg-card
    p-4 md:p-6
    shadow-sm
"
              >
                <SectionHeader
                  icon={User}
                  heading={isReturningLookup ? "Verify your saved profile" : "Personal Information"}
                  description={isReturningLookup ? "Verify your email, then confirm the matching visitor profile" : "Enter your personal contact details"}
                  color="bg-cyan-700"
                />
                {!isReturningLookup && <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <CustomInputField<VisitorFormValues>
                    name="first_name"
                    label="First Name"
                    placeholder="Rahul"
                    control={control}
                  />
                  <CustomInputField<VisitorFormValues>
                    name="last_name"
                    label="Last Name"
                    placeholder="Sharma"
                    control={control}
                  />
                </div>}
                <div className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${isReturningLookup ? "" : "mt-3"}`}>
                  {!isReturningLookup && <CustomInputField<VisitorFormValues>
                    name="phone"
                    label={checkinConfig?.require_phone !== false ? "Phone Number" : "Phone Number (Optional)"}
                    placeholder="+91 9876543210"
                    control={control}
                    required={checkinConfig?.require_phone !== false}
                  />}
                  <div className={`flex min-w-0 items-start gap-2 ${isReturningLookup ? "sm:col-span-2" : ""}`}>
                    <CustomInputField<VisitorFormValues>
                      name="email"
                      type="email"
                      label={isReturningLookup
                        ? "Registered Email Address"
                        : (checkinConfig?.require_email !== false ? "Email Address" : "Email Address (Optional)")}
                      placeholder="rahul@gmail.com"
                      control={control}
                      required={isReturningLookup || checkinConfig?.require_email !== false}
                      className="min-w-0 flex-1"
                      onChange={() => {
                        const hadMatchedProfile = returningVisitorFound || existingVisitor !== null;
                        setVisitorOtp(["", "", "", "", "", ""]);
                        setVisitorOtpSent(false);
                        setVisitorEmailVerified(false);
                        if (hadMatchedProfile) {
                          setValue("first_name", "");
                          setValue("last_name", "");
                          setValue("phone", "");
                          setValue("company", "");
                          setValue("position", "");
                          setValue("id_document_type", isIdDocRequired ? "aadhaar" : "none");
                          setValue("id_document_number", "");
                          setExistingVisitor(null);
                          setDocFile(null);
                          setDocPreview(null);
                          if (docInputRef.current) docInputRef.current.value = "";
                        }
                        setReturningProfileConfirmed(false);
                        setUpdateReturningProfile(false);
                        setReturningVisitorFound(false);
                        setVisitorResendTimer(30);
                      }}
                    />
                    {((isReturningLookup || checkinConfig?.require_email !== false || Boolean(visitorEmail?.trim())) && !visitorEmailVerified && !visitorOtpSent) ? (
                      <Button
                        type="button"
                        onClick={handleSendVisitorOtp}
                        disabled={
                          !visitorEmail ||
                          !!errors.email ||
                          sendVisitorOtpLoading
                        }
                        className="mt-6 h-9 shrink-0 bg-maroon px-3 hover:bg-maroon-dark"
                      >
                        {sendVisitorOtpLoading
                          ? "Sending…"
                          : "Verify"}
                      </Button>
                    ) : visitorEmailVerified ? (
                      <div role="status" className="mt-6 flex h-9 shrink-0 items-center text-xs font-medium text-success">
                        ✓ Verified
                      </div>
                    ) : null}
                  </div>
                </div>

                {!isReturningLookup && checkinConfig?.require_email === false && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Optional: Provide your email to receive your digital pass and meeting notifications.
                  </p>
                )}

                {isReturningProfileFlow && existingVisitor && visitorEmailVerified && (
                  <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-3" aria-label="Saved visitor profile">
                    <p className="text-sm font-semibold text-blue-950">We found a matching visitor profile</p>
                    <p className="mt-1 text-sm text-blue-900">
                      {existingVisitor.first_name} {existingVisitor.last_name} · {existingVisitor.phone.replace(/\d(?=\d{4})/g, "•")}
                    </p>
                    <p className="mt-1 text-xs text-blue-800">Confirm this is your profile. Your saved details will appear on the next step.</p>
                    <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm text-blue-950">
                      <input
                        type="checkbox"
                        checked={returningProfileConfirmed}
                        onChange={(event) => setReturningProfileConfirmed(event.target.checked)}
                        className="mt-1 size-4 accent-primary"
                      />
                      <span>This is my saved visitor profile.</span>
                    </label>
                  </div>
                )}

                {visitorOtpSent && !visitorEmailVerified && (
                  <div className="mt-3 rounded-xl border bg-white p-3 sm:p-4">
                    <div className="mb-3">
                      <h3 className="font-semibold">Verify your email</h3>

                      <p className="mt-1 text-sm text-muted-foreground">
                        Enter the six-digit code sent to your email. Check your spam folder if it is missing.
                      </p>
                    </div>

                    <OTPVerification
                      otp={visitorOtp}
                      setOtp={setVisitorOtp}
                      verifyOtpLoading={verifyVisitorOtpLoading}
                      resendLoading={visitorResendLoading}
                      resendTimer={visitorResendTimer}
                      handleVerifyOtp={handleVerifyVisitorOtp}
                      handleResendOtp={handleResendVisitorOtp}
                      className="mt-3"
                    />
                  </div>
                )}
              </motion.div>
            )}

            {/* STEP 2 — Company (optional) */}
            {step === 2 && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -40 }}
                transition={{ duration: 0.25 }}
                className="
    w-full
    rounded-xl border bg-card
    p-4 md:p-6
    shadow-sm
"
              >
                <SectionHeader
                  icon={isReturningProfileFlow ? User : Building2}
                  heading={isReturningProfileFlow ? "Your visitor details" : "Company Information"}
                  description={isReturningProfileFlow ? "Review your saved details for this visit" : "Tell us about your organization"}
                  color="bg-indigo-700"
                />
                {isReturningProfileFlow && (
                  <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <CustomInputField<VisitorFormValues>
                      name="first_name"
                      label="First Name"
                      placeholder="Rahul"
                      control={control}
                    />
                    <CustomInputField<VisitorFormValues>
                      name="last_name"
                      label="Last Name"
                      placeholder="Sharma"
                      control={control}
                    />
                    <CustomInputField<VisitorFormValues>
                      name="phone"
                      label={checkinConfig?.require_phone !== false ? "Phone Number" : "Phone Number (Optional)"}
                      placeholder="+91 9876543210"
                      control={control}
                      required={checkinConfig?.require_phone !== false}
                    />
                    <CustomInputField<VisitorFormValues>
                      name="email"
                      type="email"
                      label="Email Address"
                      placeholder="rahul@gmail.com"
                      control={control}
                      disabled
                    />
                  </div>
                )}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <CustomInputField<VisitorFormValues>
                    name="company"
                    label={checkinConfig?.require_company !== false ? "Company Name" : "Company Name (Optional)"}
                    placeholder="Infosys"
                    control={control}
                    required={checkinConfig?.require_company !== false}
                  />
                  <CustomInputField<VisitorFormValues>
                    name="position"
                    label="Position"
                    placeholder="Software Engineer"
                    control={control}
                    required={false}
                  />
                </div>
                {checkinConfig?.require_company !== false && (
                  <label className="flex items-center gap-2 mt-2 text-xs text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      {...register("is_individual")}
                      checked={Boolean(isIndividual)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setValue("is_individual", checked);
                        setValue("has_no_company", checked);
                        if (checked) {
                          setValue("company", "Individual / Personal", { shouldValidate: true });
                        } else if (getValues("company") === "Individual / Personal") {
                          setValue("company", "", { shouldValidate: true });
                        }
                      }}
                      className="size-3.5 rounded border-slate-300 text-maroon focus:ring-maroon"
                    />
                    <span>Visiting in a Personal / Individual capacity</span>
                  </label>
                )}
                <div className="mt-4">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Visitor Category {checkinConfig?.require_visitor_category ? <span className="text-rose-500">*</span> : <span className="text-xs font-normal text-muted-foreground">(Optional)</span>}
                  </label>
                  <select
                    {...register("visitor_category")}
                    defaultValue={checkinConfig?.default_visitor_category || "guest"}
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-gray-900 focus:border-maroon focus:outline-none focus:ring-1 focus:ring-maroon"
                  >
                    {(checkinConfig?.enabled_default_categories ?? ["guest", "contractor", "vendor", "technician", "auditor", "consultant", "interviewee", "delivery"]).map((catKey) => (
                      <option key={catKey} value={catKey.toLowerCase()}>
                        {STANDARD_CATEGORY_LABELS[catKey.toLowerCase()] || catKey}
                      </option>
                    ))}
                    {(checkinConfig?.custom_visitor_categories ?? []).map((customCat) => (
                      <option key={customCat} value={customCat.toLowerCase()}>
                        {customCat}
                      </option>
                    ))}
                  </select>
                </div>
                {isReturningProfileFlow && (
                  <label className="mt-4 flex cursor-pointer items-start gap-2 rounded-lg border bg-muted/30 p-3 text-sm">
                    <input
                      type="checkbox"
                      checked={updateReturningProfile}
                      onChange={(event) => setUpdateReturningProfile(event.target.checked)}
                      className="mt-0.5 size-4 accent-primary"
                    />
                    <span>Save changes to my visitor profile for future visits.</span>
                  </label>
                )}
              </motion.div>
            )}

            {/* STEP 3 — Additional */}
            {step === 3 && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, x: 40 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -40 }}
                transition={{ duration: 0.25 }}
                className="
    w-full
"
              >
                <div
                  className="
    w-full
    rounded-xl border bg-card
    p-4 md:p-6
    shadow-sm
"
                >
                  <SectionHeader
                    icon={Laptop}
                    heading="Additional Details"
                    description="Declarations & identity verification"
                    color="bg-purple-700"
                  />

                  {/* Laptop & Vehicle Declarations (Compact 2-Column Grid) */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* Laptop toggle */}
                    <div
                      className={`overflow-hidden rounded-lg border-2 transition-all ${
                        hasLaptop ? "border-purple-400 bg-purple-50/20 shadow-xs" : "border-gray-200 bg-white hover:border-purple-300"
                      }`}
                    >
                      <label className="flex cursor-pointer items-center gap-3 p-3">
                        <input
                          type="checkbox"
                          {...register("is_laptop")}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setValue("is_laptop", checked);
                            setValue("has_no_laptop", !checked);
                            if (!checked) {
                              setValue("make", "");
                              setValue("model", "");
                              setValue("serial_no", "");
                            }
                          }}
                          className="size-4 rounded border-input accent-primary"
                        />
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-purple-100 text-purple-700">
                          <Laptop className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-semibold text-gray-900">Carrying a Laptop?</p>
                            {checkinConfig?.require_laptop ? (
                              <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-semibold text-rose-700">
                                Required
                              </span>
                            ) : (
                              <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[9px] font-medium text-gray-500">
                                Optional
                              </span>
                            )}
                          </div>
                          <p className="truncate text-[11px] text-gray-500">Declare portable computer</p>
                        </div>
                      </label>
                    </div>

                    {/* Vehicle toggle */}
                    <div
                      className={`overflow-hidden rounded-lg border-2 transition-all ${
                        hasVehicle ? "border-blue-400 bg-blue-50/20 shadow-xs" : "border-gray-200 bg-white hover:border-blue-300"
                      }`}
                    >
                      <label className="flex cursor-pointer items-center gap-3 p-3">
                        <input
                          type="checkbox"
                          {...register("is_vehicle")}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setValue("is_vehicle", checked);
                            setValue("has_no_vehicle", !checked);
                            if (!checked) {
                              setValue("vehicle_no", "");
                            }
                          }}
                          className="size-4 rounded border-input accent-primary"
                        />
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                          <Car className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="text-xs font-semibold text-gray-900">Bringing a Vehicle?</p>
                            {checkinConfig?.require_vehicle ? (
                              <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-semibold text-rose-700">
                                Required
                              </span>
                            ) : (
                              <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[9px] font-medium text-gray-500">
                                Optional
                              </span>
                            )}
                          </div>
                          <p className="truncate text-[11px] text-gray-500">Register parking access</p>
                        </div>
                      </label>
                    </div>
                  </div>

                  {checkinConfig?.require_laptop && !hasLaptop && (
                    <label className="mt-2.5 flex items-start gap-2.5 rounded-lg border border-amber-200/80 bg-amber-50/70 p-3 text-xs text-amber-950 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        {...register("has_no_laptop")}
                        checked={Boolean(hasNoLaptop)}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setValue("has_no_laptop", checked);
                          if (!checked) {
                            setValue("is_laptop", true);
                          }
                        }}
                        className="mt-0.5 size-4 rounded border-amber-400 text-maroon focus:ring-maroon"
                      />
                      <span>
                        <strong>I am not carrying a laptop</strong> into the premises. (Uncheck if you brought a laptop)
                      </span>
                    </label>
                  )}

                  {checkinConfig?.require_vehicle && !hasVehicle && (
                    <label className="mt-2.5 flex items-start gap-2.5 rounded-lg border border-amber-200/80 bg-amber-50/70 p-3 text-xs text-amber-950 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        {...register("has_no_vehicle")}
                        checked={Boolean(hasNoVehicle)}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setValue("has_no_vehicle", checked);
                          if (!checked) {
                            setValue("is_vehicle", true);
                          }
                        }}
                        className="mt-0.5 size-4 rounded border-amber-400 text-maroon focus:ring-maroon"
                      />
                      <span>
                        <strong>I arrived without a vehicle</strong> (on foot, taxi, drop-off, or public transit). (Uncheck if you brought a vehicle)
                      </span>
                    </label>
                  )}

                  {/* Expandable Laptop Details */}
                  <AnimatePresence>
                    {hasLaptop && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="mt-2.5 overflow-hidden rounded-lg border border-purple-200 bg-purple-50/50 p-3"
                      >
                        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-purple-900">
                          Laptop Details {checkinConfig?.require_laptop && <span className="text-rose-500">*</span>}
                        </p>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                          <CustomInputField<VisitorFormValues>
                            name="make"
                            label="Make"
                            placeholder="Dell, Apple..."
                            control={control}
                            required={false}
                          />
                          <CustomInputField<VisitorFormValues>
                            name="model"
                            label="Model"
                            placeholder="Inspiron, MacBook..."
                            control={control}
                            required={false}
                          />
                          <CustomInputField<VisitorFormValues>
                            name="serial_no"
                            label="Serial Number"
                            placeholder="SN123456"
                            control={control}
                            required={Boolean(checkinConfig?.require_laptop)}
                          />
                        </div>
                        {checkinConfig?.require_laptop && (
                          <label className="mt-2.5 flex items-center gap-2 text-xs text-purple-900 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              {...register("has_no_laptop")}
                              checked={Boolean(hasNoLaptop)}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setValue("has_no_laptop", checked);
                                if (checked) {
                                  setValue("is_laptop", false);
                                  setValue("make", "");
                                  setValue("model", "");
                                  setValue("serial_no", "");
                                }
                              }}
                              className="size-3.5 rounded border-gray-300 text-maroon focus:ring-maroon"
                            />
                            <span>I am not carrying a laptop</span>
                          </label>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Expandable Vehicle Details */}
                  <AnimatePresence>
                    {hasVehicle && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="mt-2.5 overflow-hidden rounded-lg border border-blue-200 bg-blue-50/50 p-3"
                      >
                        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-blue-900">
                          Vehicle Details {checkinConfig?.require_vehicle && <span className="text-rose-500">*</span>}
                        </p>
                        <CustomInputField<VisitorFormValues>
                          name="vehicle_no"
                          label="Registration Number"
                          placeholder="MH12AB1234"
                          control={control}
                          required={Boolean(checkinConfig?.require_vehicle)}
                        />
                        {checkinConfig?.require_vehicle && (
                          <label className="mt-2.5 flex items-center gap-2 text-xs text-blue-900 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              {...register("has_no_vehicle")}
                              checked={Boolean(hasNoVehicle)}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setValue("has_no_vehicle", checked);
                                if (checked) {
                                  setValue("is_vehicle", false);
                                  setValue("vehicle_no", "");
                                }
                              }}
                              className="size-3.5 rounded border-gray-300 text-maroon focus:ring-maroon"
                            />
                            <span>I arrived without a vehicle (on foot, bicycle, taxi/cab, or public transport)</span>
                          </label>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* ID Document Toggle */}
                  <div
                    className={`mt-3.5 overflow-hidden rounded-lg border-2 transition-all ${
                      hasIdDoc ? "border-emerald-400 bg-emerald-50/20 shadow-xs" : "border-gray-200 bg-white hover:border-emerald-300"
                    }`}
                  >
                    <label className="flex cursor-pointer items-center gap-3 p-3">
                      <input
                        type="checkbox"
                        checked={hasIdDoc}
                        disabled={isIdDocRequired}
                        onChange={(e) => {
                          if (isIdDocRequired) return;
                          const checked = e.target.checked;
                          if (checked) {
                            const preferred = (isReturningProfileFlow && existingVisitor?.id_document_type && existingVisitor.id_document_type !== "none")
                              ? existingVisitor.id_document_type
                              : "aadhaar";
                            setValue("id_document_type", preferred as any, { shouldValidate: true });
                            if (isReturningProfileFlow && existingVisitor?.id_document_type === preferred) {
                              if (existingVisitor.id_document_name) {
                                setValue("id_document_name", existingVisitor.id_document_name, { shouldValidate: true });
                              }
                              if (existingVisitor.id_document_number) {
                                setValue("id_document_number", existingVisitor.id_document_number, { shouldValidate: true });
                              }
                            }
                          } else {
                            setValue("id_document_type", "none", { shouldValidate: true });
                            setValue("id_document_name", "");
                            setValue("id_document_number", "");
                            setDocFile(null);
                            setDocPreview(null);
                            if (docInputRef.current) docInputRef.current.value = "";
                          }
                        }}
                        className="size-4 rounded border-input accent-primary"
                      />
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="text-xs font-semibold text-gray-900">Providing Government ID Proof?</p>
                          {isIdDocRequired ? (
                            <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-semibold text-rose-700">
                              Required
                            </span>
                          ) : (
                            <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[9px] font-medium text-gray-500">
                              Optional
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-gray-500">Aadhaar, PAN, Driving License, Passport, or other ID proof</p>
                      </div>
                    </label>
                  </div>

                  {/* Expandable ID Document Details */}
                  <AnimatePresence>
                    {hasIdDoc && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="mt-2.5 overflow-hidden rounded-lg border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-3"
                      >
                      {/* Document Type & Number in responsive row */}
                      <div className={`grid grid-cols-1 gap-3 ${isGenericOther ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-gray-700">
                            Select Document Type {isIdDocRequired && <span className="text-rose-500">*</span>}
                          </label>
                          <select
                            name="id_document_type"
                            value={currentSelectValue}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === "none") {
                                setValue("id_document_type", "none", { shouldValidate: true });
                                setValue("id_document_name", "");
                                setValue("id_document_number", "");
                                setDocFile(null);
                                setDocPreview(null);
                                if (docInputRef.current) docInputRef.current.value = "";
                              } else if (val.startsWith("custom:")) {
                                const customName = val.slice(7);
                                setValue("id_document_type", "other", { shouldValidate: true });
                                setValue("id_document_name", customName, { shouldValidate: true });
                                if (isReturningProfileFlow && existingVisitor?.id_document_type === "other" && existingVisitor.id_document_name === customName) {
                                  if (existingVisitor.id_document_number) {
                                    setValue("id_document_number", existingVisitor.id_document_number, { shouldValidate: true });
                                  }
                                } else {
                                  setValue("id_document_number", "");
                                }
                                setDocFile(null);
                                setDocPreview(null);
                                if (docInputRef.current) docInputRef.current.value = "";
                              } else if (val === "other") {
                                setValue("id_document_type", "other", { shouldValidate: true });
                                setValue("id_document_name", "");
                                setValue("id_document_number", "");
                                setDocFile(null);
                                setDocPreview(null);
                                if (docInputRef.current) docInputRef.current.value = "";
                              } else {
                                const standardVal = val as "passport" | "aadhaar" | "pan" | "driving_license";
                                setValue("id_document_type", standardVal, { shouldValidate: true });
                                setValue("id_document_name", "");
                                if (isReturningProfileFlow && existingVisitor?.id_document_type === standardVal) {
                                  if (existingVisitor.id_document_number) {
                                    setValue("id_document_number", existingVisitor.id_document_number, { shouldValidate: true });
                                  }
                                } else {
                                  setValue("id_document_number", "");
                                }
                                setDocFile(null);
                                setDocPreview(null);
                                if (docInputRef.current) docInputRef.current.value = "";
                              }
                            }}
                            className="h-9 w-full rounded-md border border-gray-300 bg-white px-2.5 text-xs text-gray-900 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                          >
                            {!isIdDocRequired && (
                              <option value="none">No Document (Skip)</option>
                            )}
                            {enabledDefaultTypes.includes("aadhaar") && <option value="aadhaar">Aadhaar Card</option>}
                            {enabledDefaultTypes.includes("pan") && <option value="pan">PAN Card</option>}
                            {enabledDefaultTypes.includes("driving_license") && <option value="driving_license">Driving License</option>}
                            {enabledDefaultTypes.includes("passport") && <option value="passport">Passport</option>}
                            {customIdTypes.map((cType) => (
                              <option key={cType} value={`custom:${cType}`}>
                                {cType}
                              </option>
                            ))}
                            <option value="other">Other</option>
                          </select>
                        </div>

                        {isGenericOther && (
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-gray-700">
                              Which Document <span className="text-rose-500">*</span>
                            </label>
                            <input
                              {...register("id_document_name")}
                              type="text"
                              placeholder="e.g. Voter ID, Student ID"
                              className="h-9 w-full rounded-md border border-gray-300 bg-white px-2.5 text-xs text-gray-900 placeholder:text-gray-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                            />
                          </div>
                        )}

                        {idDocType && idDocType !== "none" ? (
                          <div>
                            <label className="mb-1 block text-[11px] font-semibold text-gray-700">
                              {idDocType === "aadhaar"
                                ? "Aadhaar Number"
                                : idDocType === "pan"
                                ? "PAN Number"
                                : idDocType === "driving_license"
                                ? "Driving License No."
                                : idDocType === "passport"
                                ? "Passport Number"
                                : idDocName
                                ? `${idDocName} Number`
                                : "Document Number"}{" "}
                              {isIdDocRequired && <span className="text-rose-500">*</span>}
                            </label>
                            <input
                              {...register("id_document_number")}
                              type="text"
                              placeholder={
                                idDocType === "aadhaar"
                                  ? "12-digit Aadhaar number"
                                  : idDocType === "pan"
                                  ? "e.g. ABCDE1234F"
                                  : idDocType === "driving_license"
                                  ? "DL number"
                                  : idDocType === "passport"
                                  ? "Passport number"
                                  : idDocName
                                  ? `Enter ${idDocName} number`
                                  : "Enter document number"
                              }
                              className="h-9 w-full rounded-md border border-gray-300 bg-white px-2.5 text-xs text-gray-900 placeholder:text-gray-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                            />
                            {isReturningProfileFlow && existingVisitor?.id_document_type &&
                              idDocType === existingVisitor.id_document_type &&
                              existingVisitor.id_document_number && (
                                <p className="mt-1 text-[11px] text-emerald-700">
                                  Verified ID registered for this visitor profile. To use another ID today, change the document type above.
                                </p>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center text-xs text-gray-400 italic pt-6 sm:pt-4">
                            Select an ID type to enter document details
                          </div>
                        )}
                      </div>

                      {/* Compact File Upload Row */}
                      {idDocType && idDocType !== "none" && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          className="pt-1"
                        >
                          <input
                            ref={docInputRef}
                            type="file"
                            accept="image/*,application/pdf"
                            capture="environment"
                            className="hidden"
                            onChange={handleDocFileChange}
                          />

                          {isReturningProfileFlow && existingVisitor?.id_document_url &&
                          idDocType === existingVisitor.id_document_type &&
                          !docFile ? (
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50/70 p-2.5">
                              <div className="flex items-center gap-2">
                                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-emerald-600 text-white">
                                  <Check className="h-4 w-4" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-emerald-950">
                                    Previously uploaded document on file
                                  </p>
                                  <p className="text-[10px] text-emerald-800">
                                    No upload required. You can replace the file if needed.
                                  </p>
                                </div>
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => docInputRef.current?.click()}
                                className="h-7 text-xs border-emerald-400 text-emerald-900 hover:bg-emerald-100 shrink-0"
                              >
                                <Upload className="mr-1.5 h-3 w-3" />
                                Replace file
                              </Button>
                            </div>
                          ) : (
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-dashed border-gray-300 bg-slate-50/60 p-2.5 hover:border-emerald-400 transition">
                              <div className="flex items-center gap-2">
                                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-emerald-100 text-emerald-700">
                                  <Upload className="h-3.5 w-3.5" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-medium text-gray-800">
                                    Document Photo or PDF {isDocUploadRequired ? (
                                      <span className="text-rose-500">*</span>
                                    ) : (
                                      <span className="text-gray-400 font-normal text-[10px]">(Optional)</span>
                                    )}
                                  </p>
                                  <p className="text-[10px] text-gray-500">PNG, JPG, PDF up to 5 MB</p>
                                </div>
                              </div>

                              {!docFile ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => docInputRef.current?.click()}
                                  className="h-8 text-xs border-emerald-300 text-emerald-800 hover:bg-emerald-50 shrink-0"
                                >
                                  <Upload className="mr-1.5 h-3.5 w-3.5" />
                                  Upload / Take photo
                                </Button>
                              ) : (
                                <div className="flex items-center gap-2 bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200">
                                  {docPreview && docPreview !== "pdf" ? (
                                    <img src={docPreview} alt="doc" className="h-6 w-8 rounded object-cover border border-emerald-300" />
                                  ) : (
                                    <span className="text-[10px] font-bold text-emerald-700">PDF</span>
                                  )}
                                  <span className="truncate text-xs font-medium text-emerald-900 max-w-[140px]">
                                    {docFile.name}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDocFile(null);
                                      setDocPreview(null);
                                      if (docInputRef.current) docInputRef.current.value = "";
                                    }}
                                    className="text-gray-400 hover:text-rose-600 p-0.5"
                                    title="Remove"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </motion.div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Compliance & Entry Documents Card */}
                {checkinConfig?.require_compliance_documents && Boolean(checkinConfig.compliance_documents?.length) && (
                  <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
                        <FileCheck2 className="size-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-semibold text-blue-950">
                          Required Compliance & Entry Documents
                        </h4>
                        <p className="text-[11px] text-blue-700">
                          Upload required permits, certificates, or passes for entry authorization.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-2.5 pt-1">
                      {checkinConfig.compliance_documents!.map((doc) => {
                        const file = complianceFiles[doc.id];
                        const preview = compliancePreviews[doc.id];
                        const existingDoc = existingVisitor?.compliance_documents?.find((d) => (d.document_id === doc.id || d.id === doc.id));
                        const hasSavedOnFile = Boolean(existingDoc?.file_url && !file);

                        return (
                          <div
                            key={doc.id}
                            className={`rounded-lg border p-3 transition-all ${
                              file || hasSavedOnFile
                                ? "border-emerald-300 bg-emerald-50/50"
                                : doc.is_mandatory
                                ? "border-amber-200 bg-white"
                                : "border-slate-200 bg-white"
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-semibold text-slate-900">
                                    {doc.name}
                                  </span>
                                  {doc.is_mandatory ? (
                                    <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-semibold text-rose-700">
                                      Mandatory
                                    </span>
                                  ) : (
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-medium text-slate-500">
                                      Optional
                                    </span>
                                  )}
                                </div>
                                {doc.description && (
                                  <p className="mt-0.5 text-[11px] text-slate-500">
                                    {doc.description}
                                  </p>
                                )}
                              </div>

                              <input
                                ref={(el) => {
                                  complianceInputRefs.current[doc.id] = el;
                                }}
                                type="file"
                                accept="image/jpeg,image/png,image/webp,application/pdf"
                                className="hidden"
                                onChange={(e) => handleComplianceFileChange(doc.id, e)}
                              />

                              {hasSavedOnFile ? (
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 bg-emerald-100/80 px-2 py-1 rounded">
                                    <Check className="size-3" /> On file
                                  </span>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => complianceInputRefs.current[doc.id]?.click()}
                                    className="h-7 text-xs border-emerald-300 text-emerald-900 hover:bg-emerald-100"
                                  >
                                    Replace
                                  </Button>
                                </div>
                              ) : file ? (
                                <div className="flex items-center gap-2 shrink-0 bg-emerald-100/70 border border-emerald-200 px-2.5 py-1 rounded">
                                  {preview === "pdf" ? (
                                    <span className="text-[10px] font-bold text-emerald-800">PDF</span>
                                  ) : (
                                    <img src={preview} alt="doc preview" className="h-6 w-8 rounded object-cover border border-emerald-300" />
                                  )}
                                  <span className="truncate text-xs font-medium text-emerald-950 max-w-[120px]">
                                    {file.name}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveComplianceFile(doc.id)}
                                    className="text-slate-400 hover:text-rose-600 p-0.5"
                                    title="Remove file"
                                  >
                                    <X className="size-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => complianceInputRefs.current[doc.id]?.click()}
                                  className="h-7 text-xs border-blue-300 text-blue-900 hover:bg-blue-100 shrink-0"
                                >
                                  <Upload className="mr-1.5 size-3" />
                                  Upload file
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                  {checkinConfig?.require_disclaimer && (
                    <div className="mt-4 rounded-xl border-2 border-amber-300 bg-amber-50/70 p-4 transition-all">
                      <label htmlFor="visitor-disclaimer-checkbox" className="flex items-start gap-3 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          id="visitor-disclaimer-checkbox"
                          {...register("disclaimer_accepted", {
                            required: checkinConfig.require_disclaimer ? "You must accept the visitor safety declaration." : false,
                          })}
                          className="mt-1 size-4 rounded border-gray-300 text-maroon accent-maroon focus:ring-maroon"
                        />
                        <div className="text-xs text-gray-800 leading-relaxed">
                          <span className="font-semibold text-gray-900 block mb-1">
                            Visitor Declaration & Safety Agreement <span className="text-rose-500">*</span>
                          </span>
                          {checkinConfig.disclaimer_text ||
                            "I confirm that the details provided are accurate and agree to follow all visitor safety, security, and confidentiality policies while on the premises."}
                        </div>
                      </label>
                      {errors.disclaimer_accepted && (
                        <p className="mt-1.5 text-[11px] font-medium text-rose-600 pl-7">
                          {errors.disclaimer_accepted.message || "Please accept the agreement to continue."}
                        </p>
                      )}
                    </div>
                  )}

                  <PlatformTermsConsent
                    id="visitor-platform-terms-checkbox"
                    checked={Boolean(platformTermsAccepted)}
                    onCheckedChange={(checked) =>
                      setValue("platform_terms_accepted", checked, { shouldValidate: true })
                    }
                    error={
                      !platformTermsAccepted && errors.platform_terms_accepted
                        ? errors.platform_terms_accepted.message || "Please accept Visit MI's Terms & Conditions."
                        : undefined
                    }
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ── Navigation bar ───────────────────────────────────────────── */}
        <div className="mt-6 flex items-center justify-between">
          {step < 0 ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setPhase("camera")}
              className="min-h-10 rounded-lg border-border px-4 text-foreground hover:bg-muted"
            >
              <ArrowLeft className="h-4 w-4" />
              Photo
            </Button>
          ) : step === 0 ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setPhase("qr")}
              className="min-h-10 rounded-lg border-border px-4 text-foreground hover:bg-muted"
            >
              <ArrowLeft className="h-4 w-4" />
              Scan
              <QrCode className="h-5 w-5" />
              {/* Scan QR Instead */}
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              onClick={prevStep}
              className="min-h-10 border-gray-300"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
          )}

          {step < 0 ? null : step !== steps.length - 1 ? (
            /* ✅ type="button" — cannot trigger form submission */
              <Button
              type="button"
              onClick={nextStep}
              disabled={
                step === 1 &&
                ((checkinConfig?.require_email !== false && !visitorEmailVerified) ||
                  (returningVisitorFound && !returningProfileConfirmed))
              }
              className="min-h-10 bg-maroon text-white shadow-sm hover:bg-maroon-dark disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
            >
              <ArrowRight className="h-4 w-4" />
              {step === 1 && checkinConfig?.require_email !== false && !visitorEmailVerified
                ? "Verify email first"
                : step === 1 && returningVisitorFound && !returningProfileConfirmed
                  ? "Confirm profile to continue"
                  : "Continue"}
            </Button>
          ) : (
            /*
                          ✅ type="button" + onClick={handleSubmit(onSubmit)}
                          This is the ONLY path that ever calls onSubmit.
                          No other step can reach it.
                        */
            <Button
              type="button"
              disabled={isSubmitting || isCheckingIn}
              onClick={() => { void handleSubmit(onSubmit)(); }}
              className="min-h-10 bg-maroon px-5 text-white shadow-sm hover:bg-maroon-dark disabled:opacity-60"
            >
              {isSubmitting || isCheckingIn ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Check className="size-4" aria-hidden="true" />}
              {isSubmitting || isCheckingIn ? "Submitting…" : "Complete check-in"}
            </Button>
          )}
        </div>

        <p className="mt-5 text-center text-xs text-muted-foreground">
          By continuing, you agree to visitor security policies and check-in
          protocols.
        </p>
      </form>
    </div>
  );
}
