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
  // CalendarCheck,
  // Clock,
  // MapPin,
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
} from "@/lib/features/visitor-check-in/visitorApi";
import type { LucideIcon } from "lucide-react";
import { visitorSchema } from "@/schema/visitorSchema";
import { useSearchEmployeesQuery } from "@/lib/features/employee/employeeApi";
import EmployeeSearchSelect from "../EmployeeSearchSelect";
import OTPVerification from "../OTPVerification";
import { useSelector } from "react-redux";
import { selectUser } from "@/lib/features/auth/authSlice";
import { notify as toast } from "@/lib/utils/toasts";
import type { SearchEmployee } from "@/lib/features/employee/employeeApi";
import type { ExistingVisitorProfile } from "@/lib/features/visitor-check-in/visitorApi";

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
    <div className="mb-6 flex items-start gap-3">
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
  { title: "Whom to Meet", subtitle: "Choose department & employee" },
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
  const [step, setStep] = useState(0);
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

  const { data, isLoading } = useSearchEmployeesQuery({
    search: debounced,
    slug
  }, {
    skip: !debounced.trim(),
  });

  //   console.log(data);

  const employees = data?.data || [];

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
    const fieldMap: Record<number, (keyof VisitorFormValues)[]> = {
      0: isOtherHost
        ? ["employee_id", "purpose", "other_person_name", "other_person_phone", "other_person_email"]
        : ["employee_id", "purpose"],
      1: ["first_name", "last_name", "phone", "email"],
      2: ["company"],
    };

    const fields = fieldMap[step];
    if (fields) {
      const valid = await trigger(fields);
      if (!valid) return;
    }

    if (step === 1 && !visitorEmailVerified) {
      return;
    }

    if (step === 1 && returningVisitorFound && !returningProfileConfirmed) {
      toast.error("Confirm that the saved visitor profile belongs to you before continuing.");
      return;
    }

    // Company is the only required profile field after email verification.
    // Skip that page when a verified returning profile already has it.
    if (step === 1 && returningVisitorFound && !updateReturningProfile && getValues("company").trim()) {
      setStep(3);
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
      formData.append("visitor_otp", visitorOtp.join(""));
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
      setStep(0);
      setPhase("done");
    } catch {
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
      const result = await verifyVisitorOtp({ email, otp: visitorOtp.join(""), slug }).unwrap();
      const saved = result.data?.existingVisitor;
      if (saved) {
        setValue("first_name", saved.first_name, { shouldValidate: true });
        setValue("last_name", saved.last_name, { shouldValidate: true });
        setValue("phone", saved.phone, { shouldValidate: true });
        setValue("position", saved.position || "", { shouldValidate: true });
        setValue("company", saved.company || "", { shouldValidate: true });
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
      // Email OTP verification confirms ownership of the saved visitor profile.
      // Reuse its saved phone and allow the visitor to continue with a new appointment.
      setReturningProfileConfirmed(Boolean(saved));
      setUpdateReturningProfile(false);
      setReturningVisitorFound(Boolean(saved));
      setVisitorEmailVerified(true);
      toast.success(saved ? "Email verified. Your saved visitor details are ready." : "Email verified.");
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
    <div className="mx-auto flex h-full w-full max-w-3xl flex-col">
      <form
        className="flex min-h-full flex-col"
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
        }}
      >
        <div className="flex-1 flex items-center justify-center">
          <AnimatePresence mode="wait">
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
    min-h-[250px]
    rounded-xl border bg-card
    p-4 md:p-6
    shadow-sm
"
              >
                <SectionHeader
                  icon={User}
                  heading="Whom to Meet & Purpose"
                  description="Select the person to meet and purpose of the meet"
                  color="bg-gradient-to-br from-[#8b1a30] to-[#6b1223]"
                />

                <EmployeeSearchSelect<VisitorFormValues>
                  employees={employees}
                  isLoading={isLoading}
                  setValue={setValue}
                  employeeSearch={employeeSearch}
                  setEmployeeSearch={setEmployeeSearch}
                  selectedEmployee={selectedEmployee}
                  setSelectedEmployee={setSelectedEmployee}
                  debounced={debounced}
                  setDebounced={setDebounced}
                  errorMsg={errors?.employee_id?.message ?? null}
                  onSelectOther={setIsOtherHost}
                />

                {isOtherHost && (
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <CustomInputField<VisitorFormValues>
                      name="other_person_name"
                      label="Person to meet"
                      placeholder="Enter the person's name"
                      control={control}
                      rules={{ required: "Enter the name of the person you are meeting." }}
                    />
                    <CustomInputField<VisitorFormValues>
                      name="other_person_phone"
                      label="Phone"
                      placeholder="Enter their phone number"
                      type="tel"
                      control={control}
                      rules={{ required: "Enter the person's phone number." }}
                    />
                    <CustomInputField<VisitorFormValues>
                      name="other_person_email"
                      label="Email"
                      placeholder="Enter their email address"
                      type="email"
                      control={control}
                      required={false}
                      rules={{
                        pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "Enter a valid email address." },
                      }}
                    />
                  </div>
                )}

                <div className="mt-4">
                  <CustomInputField<VisitorFormValues>
                    name="purpose"
                    label="Purpose of visit"
                    placeholder="Meeting with local clients"
                    control={control}
                    required={false}
                  />
                </div>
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
    min-h-[250px]
    rounded-xl border bg-card
    p-4 md:p-6
    shadow-sm
"
              >
                <SectionHeader
                  icon={User}
                  heading="Personal Information"
                  description="Enter your personal contact details"
                  color="bg-cyan-700"
                />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <CustomInputField<VisitorFormValues>
                    name="first_name"
                    label="First Name"
                    placeholder="Rahul"
                    control={control}
                    disabled={returningVisitorFound && !updateReturningProfile}
                  />
                  <CustomInputField<VisitorFormValues>
                    name="last_name"
                    label="Last Name"
                    placeholder="Sharma"
                    control={control}
                    disabled={returningVisitorFound && !updateReturningProfile}
                  />
                </div>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <CustomInputField<VisitorFormValues>
                    name="phone"
                    label="Phone Number"
                    placeholder="+91 9876543210"
                    control={control}
                    disabled={returningVisitorFound && !updateReturningProfile}
                  />
                  <CustomInputField<VisitorFormValues>
                    name="email"
                    type="email"
                    label="Email Address"
                    placeholder="rahul@gmail.com"
                    control={control}
                    onChange={() => {
                      setVisitorOtp(["", "", "", "", "", ""]);
                      setVisitorOtpSent(false);
                      setVisitorEmailVerified(false);
                      if (returningVisitorFound) {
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

                  <div className="mt-4">
                    {!visitorEmailVerified && !visitorOtpSent ? (
                      <Button
                        type="button"
                        onClick={handleSendVisitorOtp}
                        disabled={
                          !visitorEmail ||
                          !!errors.email ||
                          sendVisitorOtpLoading
                        }
                        className="bg-maroon hover:bg-maroon-dark"
                      >
                        {sendVisitorOtpLoading
                          ? "Sending OTP..."
                          : "Verify Email"}
                      </Button>
                    ) : visitorEmailVerified ? (
                      <div role="status" className="text-sm font-medium text-success">
                        ✓ Email verified{returningVisitorFound ? " · Saved details filled in" : ""}
                      </div>
                    ) : null}
                  </div>
                </div>

                {returningVisitorFound && existingVisitor && (
                  <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-3" aria-label="Saved visitor profile">
                    <p className="text-sm font-semibold text-blue-950">Returning visitor profile found</p>
                    <p className="mt-1 text-sm text-blue-900">
                      {existingVisitor.first_name} {existingVisitor.last_name} · {existingVisitor.phone.replace(/\d(?=\d{4})/g, "•")}
                    </p>
                    <p className="mt-1 text-xs text-blue-800">Your saved name and phone are reused. Equipment details are specific to this visit. Select the update option only if you want verified profile details changed.</p>
                    <label className="mt-3 flex cursor-pointer items-start gap-2 text-sm text-blue-950">
                      <input
                        type="checkbox"
                        checked={returningProfileConfirmed}
                        onChange={(event) => setReturningProfileConfirmed(event.target.checked)}
                        className="mt-1 size-4 accent-primary"
                      />
                      <span>I confirm this saved visitor profile is mine.</span>
                    </label>
                    <label className="mt-2 flex cursor-pointer items-start gap-2 text-sm text-blue-950">
                      <input
                        type="checkbox"
                        checked={updateReturningProfile}
                        onChange={(event) => setUpdateReturningProfile(event.target.checked)}
                        className="mt-1 size-4 accent-primary"
                      />
                      <span>Update my saved name, phone, company and position with the details I submit.</span>
                    </label>
                  </div>
                )}

                {visitorOtpSent && !visitorEmailVerified && (
                  <div className=" rounded-2xl border bg-white p-5 space-y-5">
                    <div>
                      <h3 className="text-center sm:text-start font-semibold text-lg">
                        Verify Email OTP
                      </h3>

                      <p className="text-center sm:text-start text-sm text-muted-foreground">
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
    min-h-[250px]
    rounded-xl border bg-card
    p-4 md:p-6
    shadow-sm
"
              >
                <SectionHeader
                  icon={Building2}
                  heading="Company Information"
                  description="Tell us about your organization"
                  color="bg-indigo-700"
                />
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
    min-h-[250px]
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
        <div className="mt-auto pt-8 flex items-center justify-between">
          {step === 0 ? (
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

          {step !== steps.length - 1 ? (
            /* ✅ type="button" — cannot trigger form submission */
            <Button
              type="button"
              onClick={nextStep}
              disabled={step === 1 && (!visitorEmailVerified || (returningVisitorFound && !returningProfileConfirmed))}
              className="min-h-10 bg-maroon text-white shadow-sm hover:bg-maroon-dark"
            >
              <ArrowRight className="h-4 w-4" />
              Continue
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
