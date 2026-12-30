import React, { useEffect, useState } from "react";
import type {
  UseFormRegister,
  Control,
  UseFormSetValue,
  UseFormWatch,
  FieldErrors,
} from "react-hook-form";

// zod not used in this component (using WalkinFormValues instead)

import { FieldGroup, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import { Laptop, Car, FileText, Upload, Trash2, Check } from "lucide-react";
import { Button } from "@/components/ui/button";

import { CustomInputField } from "../form/FormFields";
// FormLabel and visitorSchema are unused here; WalkinFormValues is used instead
import {
  useSearchEmployeesQuery,
  type SearchEmployee,
} from "@/lib/features/employee/employeeApi";
import EmployeeSearchSelect from "../EmployeeSearchSelect";
import OTPVerification from "../OTPVerification";
import type { WalkinFormValues } from "@/schema/visitorSchema";
import type { CheckInFormConfig } from "@/lib/features/platform/platformApi";
import type { ExistingVisitorProfile } from "@/lib/features/visitor-check-in/visitorApi";

type CheckInFormProps = {
  control: Control<WalkinFormValues>;
  register: UseFormRegister<WalkinFormValues>;
  setValue: UseFormSetValue<WalkinFormValues>;
  selectedEmployee: SearchEmployee | null;
  setSelectedEmployee: React.Dispatch<
    React.SetStateAction<SearchEmployee | null>
  >;
  hasLaptop: boolean;
  hasVehicle: boolean;
  errorMsg?: string | null;

  // Walk-in specific props
  org_slug: string | null;
  isWalkIn?: boolean;
  checkinConfig?: CheckInFormConfig | null;
  savedProfile?: ExistingVisitorProfile | null;
  docFile?: File | null;
  docPreview?: string | null;
  onDocFileChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveDocFile?: () => void;
  docInputRef?: React.RefObject<HTMLInputElement | null>;
  showVisitorEmailVerification?: boolean;
  visitorOtpSent?: boolean;
  visitorEmailVerified?: boolean;
  visitorOtpError?: string;
  returningVisitorFound?: boolean;
  handleSendVisitorOtp?: () => void;
  sendVisitorOtpLoading?: boolean;
  visitorOtp?: string[];
  setVisitorOtp?: React.Dispatch<React.SetStateAction<string[]>>;
  verifyVisitorOtpLoading?: boolean;
  visitorResendLoading?: boolean;
  visitorResendTimer?: number;
  handleVerifyVisitorOtp?: () => void;
  handleResendVisitorOtp?: () => void;
  onVisitorEmailChange?: (value: string) => void;
  watch: UseFormWatch<WalkinFormValues>;
  errors: FieldErrors<WalkinFormValues>;
  branchName?: string;
  otherBranches?: string[];
};

export default function CheckInForm({
  control,
  register,
  hasLaptop,
  hasVehicle,
  setValue,
  selectedEmployee,
  setSelectedEmployee,
  errorMsg,
  org_slug,
  isWalkIn = false,
  checkinConfig,
  savedProfile,
  docFile,
  docPreview,
  onDocFileChange,
  onRemoveDocFile,
  docInputRef,
  showVisitorEmailVerification,
  visitorOtpSent,
  visitorEmailVerified,
  visitorOtpError,
  returningVisitorFound,
  handleSendVisitorOtp,
  sendVisitorOtpLoading,
  visitorOtp,
  setVisitorOtp,
  verifyVisitorOtpLoading,
  visitorResendLoading,
  visitorResendTimer,
  handleVerifyVisitorOtp,
  handleResendVisitorOtp,
  onVisitorEmailChange,
  watch,
  errors,
  branchName,
  otherBranches,
}: CheckInFormProps) {
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [isOtherHost, setIsOtherHost] = useState(false);
  const idDocType = watch("id_document_type");
  const idDocName = watch("id_document_name");
  const isIdDocRequired = Boolean(checkinConfig?.require_id_document || checkinConfig?.require_id_document_upload);
  const isDocUploadRequired = Boolean(checkinConfig?.require_id_document_upload);
  const hasIdDoc = Boolean(isIdDocRequired || (idDocType && idDocType !== "none"));

  const enabledDefaultTypes = checkinConfig?.enabled_default_id_types ?? ["aadhaar", "pan", "driving_license", "passport"];
  const customIdTypes = checkinConfig?.custom_id_types ?? [];
  const isCustomSelected = idDocType === "other" && Boolean(idDocName && customIdTypes.includes(idDocName));
  const isGenericOther = idDocType === "other" && !isCustomSelected;
  const currentSelectValue = isCustomSelected ? `custom:${idDocName}` : (idDocType || "none");

  const isCategoryRequired = Boolean(checkinConfig?.require_visitor_category);
  const enabledDefaultCategories = checkinConfig?.enabled_default_categories ?? ["guest", "contractor", "vendor", "technician", "auditor", "consultant", "interviewee", "delivery"];
  const customCategories = checkinConfig?.custom_visitor_categories ?? [];
  const standardCategoryLabels: Record<string, string> = {
    guest: "Guest",
    contractor: "Contractor",
    vendor: "Vendor",
    technician: "Technician",
    auditor: "Auditor",
    consultant: "Consultant",
    interviewee: "Interview Candidate",
    delivery: "Delivery",
  };

  useEffect(() => {
    if (isIdDocRequired) {
      if (!idDocType || idDocType === "none") {
        const firstDefault = enabledDefaultTypes[0];
        if (firstDefault) {
          setValue("id_document_type", firstDefault);
        } else if (customIdTypes[0]) {
          setValue("id_document_type", "other");
          setValue("id_document_name", customIdTypes[0]);
        } else {
          setValue("id_document_type", "other");
        }
      }
    }
  }, [isIdDocRequired, idDocType, setValue, enabledDefaultTypes, customIdTypes]);

  useEffect(() => {
    if (selectedEmployee) return;

    const timer = setTimeout(() => {
      setDebounced(employeeSearch);
    }, 300);

    return () => clearTimeout(timer);
  }, [employeeSearch, selectedEmployee]);

  const { data, isLoading: empSearchLoading } = useSearchEmployeesQuery(
    {search: debounced, slug: org_slug},
    {
      skip: debounced.trim().length < 2,
    },
  );

  const employees = data?.data || [];

  return (
    <FieldGroup className="max-w-3xl">
      <FieldSet>
        <FieldGroup className="gap-2">
          {/* Whom to Meet & Purpose of Visit (Walk-in only) */}
          {isWalkIn && (
            <div className="border border-gray-200 p-4 rounded-xl">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-start">
                <div>
                  <h3 className="font-semibold text-sm mb-1">
                    Whom To Meet{" "}
                    {checkinConfig?.require_host !== false ? (
                      <span className="text-red-500">*</span>
                    ) : (
                      <span className="text-xs font-normal text-muted-foreground">(Optional)</span>
                    )}
                  </h3>

                  <EmployeeSearchSelect<WalkinFormValues>
                    employees={employees}
                    isLoading={empSearchLoading}
                    setValue={setValue}
                    employeeSearch={employeeSearch}
                    setEmployeeSearch={setEmployeeSearch}
                    selectedEmployee={selectedEmployee}
                    setSelectedEmployee={setSelectedEmployee}
                    debounced={debounced}
                    setDebounced={setDebounced}
                    errorMsg={errorMsg}
                    onSelectOther={setIsOtherHost}
                    branchName={branchName}
                    otherBranches={otherBranches}
                  />
                </div>

                <div>
                  <label htmlFor="purpose" className="block font-semibold text-sm mb-1">
                    Purpose of visit{" "}
                    {checkinConfig?.require_purpose !== false ? (
                      <span className="text-red-500">*</span>
                    ) : (
                      <span className="text-xs font-normal text-muted-foreground">(Optional)</span>
                    )}
                  </label>

                  <CustomInputField<WalkinFormValues>
                    name="purpose"
                    placeholder="Meeting with local clients"
                    control={control}
                    required={checkinConfig?.require_purpose !== false}
                  />
                </div>
              </div>

              {isOtherHost && (
                <div className="mt-4 rounded-lg border border-amber-200/70 bg-amber-50/40 p-3.5">
                  <div className="mb-2.5">
                    <p className="text-xs font-semibold text-gray-800">
                      Host Details <span className="font-normal text-muted-foreground">(Person the visitor is meeting)</span>
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Please enter the contact details of the host or employee at the organization the visitor is here to meet.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <CustomInputField<WalkinFormValues>
                      name="other_person_name"
                      label="Host / Person to Meet"
                      placeholder="Enter host's full name"
                      control={control}
                      required={true}
                      rules={{ required: "Enter the name of the person you are meeting." }}
                    />
                    <CustomInputField<WalkinFormValues>
                      name="other_person_phone"
                      label="Host Phone"
                      placeholder="Enter host's phone number"
                      type="tel"
                      control={control}
                      required={true}
                      rules={{ required: "Enter the person's phone number." }}
                    />
                    <CustomInputField<WalkinFormValues>
                      name="other_person_email"
                      label="Host Email"
                      placeholder="Enter host's email (optional)"
                      type="email"
                      control={control}
                      required={false}
                      rules={{ pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "Enter a valid email address." } }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Personal Information */}
          <div className="border border-gray-200 p-4 rounded-xl">
            <h3 className="font-semibold text-sm mb-1">Personal Information</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <CustomInputField<WalkinFormValues>
                name="first_name"
                label="First Name"
                placeholder="Rahul"
                control={control}
              />

              <CustomInputField<WalkinFormValues>
                name="last_name"
                label="Last Name"
                placeholder="Sharma"
                control={control}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2 mb-2">
              <CustomInputField<WalkinFormValues>
                name="phone"
                label={checkinConfig?.require_phone !== false ? "Phone Number" : "Phone Number (Optional)"}
                placeholder="+91 9876543210"
                control={control}
                required={checkinConfig?.require_phone !== false}
              />

              <div className="space-y-1">
                <CustomInputField<WalkinFormValues>
                  name="email"
                  type="email"
                  label={checkinConfig?.require_email !== false ? "Email Address" : "Email Address (Optional)"}
                  placeholder="rahul@gmail.com"
                  control={control}
                  required={checkinConfig?.require_email !== false}
                  onChange={onVisitorEmailChange}
                />
                {checkinConfig?.require_email === false && (
                  <p className="text-[11px] text-muted-foreground">
                    Optional: Enter email for digital visitor pass and meeting updates.
                  </p>
                )}
              </div>

              {isWalkIn && showVisitorEmailVerification && (checkinConfig?.require_email !== false || Boolean(watch("email")?.trim())) && (
                <div className="mt-3 sm:col-span-2">
                  {!visitorEmailVerified && !visitorOtpSent ? (
                    <Button
                      type="button"
                      onClick={handleSendVisitorOtp}
                      disabled={!watch("email") || !!errors.email || sendVisitorOtpLoading}
                      className="bg-maroon hover:bg-maroon-dark"
                    >
                      {sendVisitorOtpLoading ? "Sending OTP..." : "Verify Email"}
                    </Button>
                  ) : visitorEmailVerified ? (
                    <div role="status" className="text-sm font-medium text-green-800">Email verified{returningVisitorFound ? " · Saved visitor details filled in" : ""}</div>
                  ) : null}
                </div>
              )}

            </div>
          </div>

          {isWalkIn && visitorOtpSent && !visitorEmailVerified && (
            <div className="rounded-2xl border bg-white p-5 space-y-5">
              <div>
                <h3 className="font-semibold text-lg">Verify Email OTP</h3>
                <p className="text-sm text-muted-foreground">Enter the six-digit code sent to the visitor’s email. Check spam if it is not in the inbox.</p>
              </div>
              <OTPVerification
                otp={visitorOtp!}
                setOtp={setVisitorOtp!}
                verifyOtpLoading={verifyVisitorOtpLoading}
                resendLoading={visitorResendLoading}
                resendTimer={visitorResendTimer}
                handleVerifyOtp={handleVerifyVisitorOtp!}
                handleResendOtp={handleResendVisitorOtp!}
              />
              {visitorOtpError && (
                <p role="alert" className="text-sm text-red-700">
                  {visitorOtpError}
                </p>
              )}
            </div>
          )}

          {/* Company Information */}
          <div className="border border-gray-200 p-4 rounded-xl">
            <h3 className="font-semibold text-sm my-1">
              Company Information {checkinConfig?.require_company !== false ? (
                <span className="text-rose-500">*</span>
              ) : (
                <span className="text-xs font-normal text-muted-foreground">(Optional)</span>
              )}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <CustomInputField<WalkinFormValues>
                name="company"
                label={checkinConfig?.require_company !== false ? "Company Name" : "Company Name (Optional)"}
                placeholder="Infosys"
                control={control}
                required={checkinConfig?.require_company !== false}
              />

              <CustomInputField<WalkinFormValues>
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
                  checked={Boolean(watch("is_individual"))}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setValue("is_individual", checked);
                    setValue("has_no_company", checked);
                    if (checked) {
                      setValue("company", "Individual / Personal", { shouldValidate: true });
                    } else if (watch("company") === "Individual / Personal") {
                      setValue("company", "", { shouldValidate: true });
                    }
                  }}
                  className="size-3.5 rounded border-slate-300 text-maroon focus:ring-maroon"
                />
                <span>Visiting in a Personal / Individual capacity</span>
              </label>
            )}

            <div className="mt-2">
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Visitor Category {isCategoryRequired ? <span className="text-rose-500">*</span> : <span className="text-xs font-normal text-muted-foreground">(Optional)</span>}
              </label>
              <select
                {...register("visitor_category")}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-gray-900 focus:border-maroon focus:outline-none focus:ring-1 focus:ring-maroon"
                defaultValue={checkinConfig?.default_visitor_category || "guest"}
              >
                {enabledDefaultCategories.map((catKey) => (
                  <option key={catKey} value={catKey.toLowerCase()}>
                    {standardCategoryLabels[catKey.toLowerCase()] || catKey}
                  </option>
                ))}
                {customCategories.map((customCat) => (
                  <option key={customCat} value={customCat.toLowerCase()}>
                    {customCat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Current visit declarations (Walk-in) */}
          {isWalkIn && (
            <div className="border border-gray-200 p-4 rounded-xl space-y-3 bg-white">
              <fieldset className="grid gap-3 sm:grid-cols-3">
                <legend className="mb-2 text-sm font-medium">
                  Current visit declarations
                </legend>
                <label className="flex items-center gap-2 rounded-md border p-3 text-sm cursor-pointer hover:border-primary/50 transition-colors">
                  <input
                    type="checkbox"
                    {...register("is_laptop")}
                    checked={Boolean(watch("is_laptop"))}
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
                    className="bg-slate-50 border border-slate-150 rounded-md"
                  />
                  <Laptop className="size-4" aria-hidden="true" /> Laptop
                  {checkinConfig?.require_laptop ? (
                    <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-semibold text-rose-700 ml-auto">
                      Required
                    </span>
                  ) : (
                    <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[9px] font-medium text-gray-500 ml-auto">
                      Optional
                    </span>
                  )}
                </label>
                <label className="flex items-center gap-2 rounded-md border p-3 text-sm cursor-pointer hover:border-primary/50 transition-colors">
                  <input
                    type="checkbox"
                    {...register("is_vehicle")}
                    checked={Boolean(watch("is_vehicle"))}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setValue("is_vehicle", checked);
                      setValue("has_no_vehicle", !checked);
                      if (!checked) {
                        setValue("vehicle_no", "");
                      }
                    }}
                    className="bg-slate-50 border border-slate-150 rounded-md"
                  />
                  <Car className="size-4" aria-hidden="true" /> Vehicle
                  {checkinConfig?.require_vehicle ? (
                    <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-semibold text-rose-700 ml-auto">
                      Required
                    </span>
                  ) : (
                    <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[9px] font-medium text-gray-500 ml-auto">
                      Optional
                    </span>
                  )}
                </label>
                <label className="flex items-center gap-2 rounded-md border p-3 text-sm cursor-pointer hover:border-primary/50 transition-colors">
                  <input
                    type="checkbox"
                    checked={hasIdDoc}
                    disabled={isIdDocRequired}
                    onChange={(e) => {
                      if (isIdDocRequired) return;
                      const checked = e.target.checked;
                      if (checked) {
                        const preferred = (savedProfile?.id_document_type && savedProfile.id_document_type !== "none")
                          ? (savedProfile.id_document_type as "passport" | "aadhaar" | "pan" | "driving_license" | "other")
                          : "aadhaar";
                        setValue("id_document_type", preferred, { shouldValidate: true });
                        if (savedProfile?.id_document_type === preferred) {
                          if (savedProfile.id_document_name) {
                            setValue("id_document_name", savedProfile.id_document_name, { shouldValidate: true });
                          }
                          if (savedProfile.id_document_number) {
                            setValue("id_document_number", savedProfile.id_document_number, { shouldValidate: true });
                          }
                        }
                      } else {
                        setValue("id_document_type", "none", { shouldValidate: true });
                        setValue("id_document_name", "");
                        setValue("id_document_number", "");
                        onRemoveDocFile?.();
                      }
                    }}
                    className="bg-slate-50 border border-slate-150 rounded-md"
                  />
                  <FileText className="size-4 text-emerald-700" aria-hidden="true" /> Government ID Proof
                  {isIdDocRequired ? (
                    <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-semibold text-rose-700 ml-auto">
                      Required
                    </span>
                  ) : (
                    <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[9px] font-medium text-gray-500 ml-auto">
                      Optional
                    </span>
                  )}
                </label>
              </fieldset>

              {hasLaptop ? (
                <div className="space-y-2">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="space-y-1 text-sm">
                      Make
                      <Input
                        {...register("make")}
                        placeholder="Make (e.g. Dell, Apple)"
                        className="bg-slate-50 border border-slate-150 rounded-md"
                      />
                    </label>
                    <label className="space-y-1 text-sm">
                      Model
                      <Input
                        {...register("model")}
                        placeholder="Model (e.g. Inspiron 15, Pro)"
                        className="bg-slate-50 border border-slate-150 rounded-md"
                      />
                    </label>
                    <label className="space-y-1 text-sm">
                      Serial number {checkinConfig?.require_laptop && <span className="text-rose-500">*</span>}
                      <Input
                        {...register("serial_no")}
                        placeholder="Serial number (e.g. SN123456789)"
                        required={Boolean(checkinConfig?.require_laptop)}
                        className="bg-slate-50 border border-slate-150 rounded-md"
                      />
                    </label>
                  </div>
                  {checkinConfig?.require_laptop && (
                    <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        {...register("has_no_laptop")}
                        checked={Boolean(watch("has_no_laptop"))}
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
                        className="size-3.5 rounded border-slate-300 text-maroon focus:ring-maroon"
                      />
                      <span>I am not carrying a laptop</span>
                    </label>
                  )}
                </div>
              ) : (
                checkinConfig?.require_laptop && (
                  <label className="flex items-start gap-2.5 rounded-lg border border-amber-200/80 bg-amber-50/70 p-3 text-xs text-amber-950 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      {...register("has_no_laptop")}
                      checked={Boolean(watch("has_no_laptop"))}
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
                )
              )}

              {hasVehicle ? (
                <div className="space-y-2">
                  <label className="block space-y-1 text-sm">
                    Vehicle registration {checkinConfig?.require_vehicle && <span className="text-rose-500">*</span>}
                    <Input
                      {...register("vehicle_no")}
                      placeholder="Vehicle registration (e.g. MH12AB1234)"
                      required={Boolean(checkinConfig?.require_vehicle)}
                      className="bg-slate-50 border border-slate-150 rounded-md"
                    />
                  </label>
                  {checkinConfig?.require_vehicle && (
                    <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        {...register("has_no_vehicle")}
                        checked={Boolean(watch("has_no_vehicle"))}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setValue("has_no_vehicle", checked);
                          if (checked) {
                            setValue("is_vehicle", false);
                            setValue("vehicle_no", "");
                          }
                        }}
                        className="size-3.5 rounded border-slate-300 text-maroon focus:ring-maroon"
                      />
                      <span>I arrived without a vehicle (on foot, bicycle, taxi/cab, or public transport)</span>
                    </label>
                  )}
                </div>
              ) : (
                checkinConfig?.require_vehicle && (
                  <label className="flex items-start gap-2.5 rounded-lg border border-amber-200/80 bg-amber-50/70 p-3 text-xs text-amber-950 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      {...register("has_no_vehicle")}
                      checked={Boolean(watch("has_no_vehicle"))}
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
                )
              )}

              {hasIdDoc && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
                  <div className={`grid grid-cols-1 gap-3 ${isGenericOther ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-gray-700">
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
                            onRemoveDocFile?.();
                          } else if (val.startsWith("custom:")) {
                            const customName = val.slice(7);
                            setValue("id_document_type", "other", { shouldValidate: true });
                            setValue("id_document_name", customName, { shouldValidate: true });
                            if (savedProfile?.id_document_type === "other" && savedProfile.id_document_name === customName) {
                              if (savedProfile.id_document_number) {
                                setValue("id_document_number", savedProfile.id_document_number, { shouldValidate: true });
                              }
                            } else {
                              setValue("id_document_number", "");
                            }
                            onRemoveDocFile?.();
                          } else if (val === "other") {
                            setValue("id_document_type", "other", { shouldValidate: true });
                            setValue("id_document_name", "");
                            setValue("id_document_number", "");
                            onRemoveDocFile?.();
                          } else {
                            const standardVal = val as "passport" | "aadhaar" | "pan" | "driving_license";
                            setValue("id_document_type", standardVal, { shouldValidate: true });
                            setValue("id_document_name", "");
                            if (savedProfile?.id_document_type === standardVal) {
                              if (savedProfile.id_document_number) {
                                setValue("id_document_number", savedProfile.id_document_number, { shouldValidate: true });
                              }
                            } else {
                              setValue("id_document_number", "");
                            }
                            onRemoveDocFile?.();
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
                        <label className="mb-1 block text-xs font-semibold text-gray-700">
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
                        <label className="mb-1 block text-xs font-semibold text-gray-700">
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
                        {savedProfile?.id_document_type &&
                          idDocType === savedProfile.id_document_type &&
                          savedProfile.id_document_number && (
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

                  {idDocType && idDocType !== "none" && (
                    <div className="pt-1">
                      <input
                        ref={docInputRef}
                        type="file"
                        accept="image/*,application/pdf"
                        capture="environment"
                        className="hidden"
                        onChange={onDocFileChange}
                      />

                      {savedProfile?.id_document_url &&
                      idDocType === savedProfile.id_document_type &&
                      !docFile ? (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50/70 p-2.5">
                          <div className="flex items-center gap-2">
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-emerald-600 text-white">
                              <Check className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-emerald-950">
                                Previously verified document on file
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
                            onClick={() => docInputRef?.current?.click()}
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
                              onClick={() => docInputRef?.current?.click()}
                              className="h-8 text-xs border-emerald-300 text-emerald-800 hover:bg-emerald-50 shrink-0"
                            >
                              <Upload className="mr-1.5 h-3.5 w-3.5" />
                              Choose file
                            </Button>
                          ) : (
                            <div className="flex items-center gap-2 shrink-0">
                              {docPreview ? (
                                <img
                                  src={docPreview}
                                  alt="Document preview"
                                  className="h-8 w-12 rounded object-cover border border-emerald-300"
                                />
                              ) : (
                                <span className="text-[11px] font-medium text-emerald-800 max-w-[120px] truncate">
                                  {docFile.name}
                                </span>
                              )}
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={onRemoveDocFile}
                                className="h-7 w-7 p-0 text-red-500 hover:bg-red-50 hover:text-red-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </FieldGroup>
      </FieldSet>
    </FieldGroup>
  );
}
