import { useEffect, useRef, useState } from "react";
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
  // Clock,
  // Clock3,
  // CalendarIcon,
  QrCode,
  Loader2,
} from "lucide-react";
// import { format } from "date-fns"
import { Button } from "../ui/button";
import { CustomInputField } from "../form/FormFields";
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
import { SearchableSelect } from "@/components/ui/searchable-select";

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
  { title: "Additional", subtitle: "Laptop & vehicle info" },
];

// ─── Main form ─────────────────────────────────────────────────────────────────
export default function VisitorForm({
  slug,
  setPhase,
  // capturedImage,
  capturedFile,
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
      purpose: "",
      is_laptop: false,
      make: "",
      model: "",
      serial_no: "",
      is_vehicle: false,
      vehicle_no: "",
      employee_id: "",
      other_person_name: "",
      other_person_phone: "",
      other_person_email: "",
      // department_id: "",
    },
    mode: "onChange",
  });

  const hasLaptop = useWatch({ control, name: "is_laptop" });
  const hasVehicle = useWatch({ control, name: "is_vehicle" });
  const visitorEmail = useWatch({ control, name: "email" });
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

    const fieldMap: Record<number, (keyof VisitorFormValues)[]> = {
      0: isOtherHost
        ? ["employee_id", "purpose", "other_person_name", "other_person_phone", "other_person_email"]
        : ["employee_id", "purpose"],
      1: isReturningLookup ? ["email"] : ["first_name", "last_name", "phone", "email"],
      2: isReturningProfileFlow
        ? ["first_name", "last_name", "phone", "company"]
        : ["company"],
    };

    const fields = fieldMap[step];
    if (fields) {
      const valid = await trigger(fields);
      if (!valid) return;
    }

    if (step === 1 && !visitorEmailVerified) {
      return;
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
      setStep(2);
      return;
    }

    setStep((p) => p + 1);
  };

  const prevStep = () => setStep((p) => Math.max(p - 1, 0));

  // ── Submit — invoked ONLY by the final button's onClick ───────────────────
  const onSubmit = async (data: VisitorFormValues) => {
    if (submitLock.current || isCheckingIn) return;
    if (!visitorEmailVerified) {
      toast.error("Verify the visitor’s email before completing check-in.");
      return;
    }
    if (!capturedFile) {
      toast.error("A visitor photo is required. Capture or choose a photo to continue.");
      setPhase("camera");
      return;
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

      formData.append(
        "loggedin_user",
        typeof loggedin_user === "string" ? "" : JSON.stringify(loggedin_user),
      );

      // Employee
      formData.append("employee_id", data.employee_id);
      if (isOtherHost) {
        formData.append("other_person_name", data.other_person_name?.trim() || "");
        formData.append("other_person_phone", data.other_person_phone?.trim() || "");
        formData.append("other_person_email", data.other_person_email?.trim() || "");
      }

      // Photo file
      formData.append("visitor_photo", capturedFile);

      // ── Laptop Logic ─────────────────────────────
      const hasLaptopDetails =
        !!data.make?.trim() || !!data.model?.trim() || !!data.serial_no?.trim();

      formData.append("is_laptop", String(hasLaptopDetails));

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
      const hasVehicleDetails = !!data.vehicle_no?.trim();

      formData.append("is_vehicle", String(hasVehicleDetails));

      if (hasVehicleDetails) {
        formData.append("vehicle_no", (data.vehicle_no ?? "").trim());
      } else {
        formData.append("vehicle_no", "");
      }

      formData.append("update_visitor_profile", String(returningVisitorFound && updateReturningProfile));
      const result = await checkInVisitor({ slug, formData }).unwrap();
      const profileUpdated = Boolean(
        (result.data as { visitor_profile_updated?: boolean } | undefined)?.visitor_profile_updated,
      );
      if (profileUpdated) toast.success("Your saved visitor profile was updated.");

      reset();
      setStep(-1);
      setVisitorType(null);
      setVisitorEmailVerified(false);
      setReturningVisitorFound(false);
      setExistingVisitor(null);
      setReturningProfileConfirmed(false);
      setUpdateReturningProfile(false);
      setPhase("done");
    } catch (error) {
      const message = error && typeof error === "object" && "data" in error
        ? String((error as { data?: { message?: string } }).data?.message ?? "")
        : "";
      if (message.toLowerCase().includes("email verification expired")) {
        setVisitorEmailVerified(false);
        setVisitorOtpSent(false);
        setVisitorOtp(["", "", "", "", "", ""]);
        setVisitorResendTimer(0);
        setStep(1);
        toast.error(`${message} Your entered details and photo are still here.`);
        return;
      }
      toast.error("Unable to complete check-in. Verify the details and try again.");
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
      const saved = lookupExistingProfile ? result.data?.existingVisitor : null;
      if (lookupExistingProfile) {
        if (!saved) {
          setVisitorType("new");
          toast.success("No saved profile was found. Continue by entering your details.");
        }
      }
      // Equipment and vehicle declarations apply to this visit; a previous
      // check-in's choices must never silently carry over.
      setValue("is_laptop", false);
      setValue("make", "");
      setValue("model", "");
      setValue("serial_no", "");
      setValue("is_vehicle", false);
      setValue("vehicle_no", "");
      setExistingVisitor(saved || null);
      // Require explicit confirmation before revealing saved details on the next step.
      setReturningProfileConfirmed(false);
      setUpdateReturningProfile(false);
      setReturningVisitorFound(Boolean(saved));
      setVisitorEmailVerified(true);
      if (lookupExistingProfile && saved) {
        toast.success("Email verified. Confirm the matching profile to continue.");
      } else if (!lookupExistingProfile) {
        toast.success("Email verified. Enter your personal details to continue.");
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
                    <label className="text-sm font-medium">Host <span className="text-destructive">*</span></label>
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
                    />
                  </div>
                  <CustomInputField<VisitorFormValues>
                    name="purpose"
                    label="Purpose of visit"
                    placeholder="e.g. Project meeting"
                    control={control}
                    required={false}
                  />
                </div>
                {isOtherHost && (
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <CustomInputField<VisitorFormValues>
                      name="other_person_name"
                      label="Person to meet"
                      placeholder="Name"
                      control={control}
                      rules={{ required: "Enter the name of the person you are meeting." }}
                    />
                    <CustomInputField<VisitorFormValues>
                      name="other_person_phone"
                      label="Phone"
                      placeholder="Phone number"
                      type="tel"
                      control={control}
                      rules={{ required: "Enter the person's phone number." }}
                    />
                    <CustomInputField<VisitorFormValues>
                      name="other_person_email"
                      label="Email"
                      placeholder="Email address"
                      type="email"
                      control={control}
                      required={false}
                      rules={{
                        pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "Enter a valid email address." },
                      }}
                    />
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
                    label="Phone Number"
                    placeholder="+91 9876543210"
                    control={control}
                  />}
                  <div className={`flex min-w-0 items-start gap-2 ${isReturningLookup ? "sm:col-span-2" : ""}`}>
                    <CustomInputField<VisitorFormValues>
                      name="email"
                      type="email"
                      label="Email Address"
                      placeholder="rahul@gmail.com"
                      control={control}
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
                          setExistingVisitor(null);
                        }
                        setReturningProfileConfirmed(false);
                        setUpdateReturningProfile(false);
                        setReturningVisitorFound(false);
                        setVisitorResendTimer(30);
                      }}
                    />
                    {!visitorEmailVerified && !visitorOtpSent ? (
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
                      label="Phone Number"
                      placeholder="+91 9876543210"
                      control={control}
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
                    label="Company Name"
                    placeholder="Infosys"
                    control={control}
                    required={true}
                  />
                  <CustomInputField<VisitorFormValues>
                    name="position"
                    label="Position"
                    placeholder="Software Engineer"
                    control={control}
                    required={false}
                  />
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
                    description="Optional security & parking information"
                    color="bg-purple-700"
                  />

                  {/* Laptop toggle */}
                  <div className="overflow-hidden rounded-md border-2 border-gray-200 transition-all hover:border-purple-300">
                    <label className="group flex cursor-pointer items-center gap-4 px-4 py-3">
                      <input
                        type="checkbox"
                        {...register("is_laptop")}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setValue("is_laptop", checked);
                          if (!checked) {
                            setValue("make", "");
                            setValue("model", "");
                            setValue("serial_no", "");
                          }
                        }}
                        className="size-4 rounded border-input accent-primary"
                      />
                      <div className="flex flex-1 items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-purple-100 transition-colors group-hover:bg-purple-200">
                          <Laptop className="h-4 w-4 text-purple-700" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-gray-900">
                            Carrying a Laptop?
                          </p>
                          <p className="text-xs text-gray-500">
                            Security will register your device
                          </p>
                        </div>
                      </div>
                    </label>
                    <AnimatePresence>
                      {hasLaptop && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          className="border-t border-purple-100 bg-purple-50/60"
                        >
                          <div className="space-y-4 p-5">
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                              <CustomInputField<VisitorFormValues>
                                name="make"
                                label="Laptop Make"
                                placeholder="Dell"
                                control={control}
                                required={false}
                              />
                              <CustomInputField<VisitorFormValues>
                                name="model"
                                label="Laptop Model"
                                placeholder="Inspiron 15"
                                control={control}
                                required={false}
                              />
                            </div>
                            <CustomInputField<VisitorFormValues>
                              name="serial_no"
                              label="Serial Number"
                              placeholder="SN123456789"
                              control={control}
                              required={false}
                            />
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Vehicle toggle */}
                  <div className="mt-5 overflow-hidden rounded-md border-2 border-gray-200 transition-all hover:border-blue-300">
                    <label className="group flex cursor-pointer items-center gap-4 px-4 py-3">
                      <input
                        type="checkbox"
                        {...register("is_vehicle")}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setValue("is_vehicle", checked);
                          if (!checked) setValue("vehicle_no", "");
                        }}
                        className="size-4 rounded border-input accent-primary"
                      />
                      <div className="flex flex-1 items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 transition-colors group-hover:bg-blue-200">
                          <Car className="h-4 w-4 text-blue-700" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-gray-900">
                            Bringing a Vehicle?
                          </p>
                          <p className="text-xs text-gray-500">
                            Register for parking access
                          </p>
                        </div>
                      </div>
                    </label>
                    <AnimatePresence>
                      {hasVehicle && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          className="border-t border-blue-100 bg-blue-50/60"
                        >
                          <div className="p-5">
                            <CustomInputField<VisitorFormValues>
                              name="vehicle_no"
                              label="Vehicle Registration Number"
                              placeholder="MH12AB1234"
                              control={control}
                              required={false}
                            />
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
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
              disabled={step === 1 && (!visitorEmailVerified || (returningVisitorFound && !returningProfileConfirmed))}
              className="min-h-10 bg-maroon text-white shadow-sm hover:bg-maroon-dark disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
            >
              <ArrowRight className="h-4 w-4" />
              {step === 1 && !visitorEmailVerified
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
