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
}: CheckInFormProps) {
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [isOtherHost, setIsOtherHost] = useState(false);
  const idDocType = watch("id_document_type");
  const hasIdDoc = Boolean(checkinConfig?.require_id_document || (idDocType && idDocType !== "none"));

  useEffect(() => {
    if (checkinConfig?.require_id_document) {
      if (!idDocType || idDocType === "none") {
        setValue("id_document_type", "aadhaar");
      }
    }
  }, [checkinConfig?.require_id_document, idDocType, setValue]);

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
      skip: !debounced.trim(),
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
                  <h3 className="font-semibold text-sm mb-1">Whom To Meet</h3>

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
                  />
                </div>

                <div>
                  <label htmlFor="purpose" className="block font-semibold text-sm mb-1">
                    Purpose of visit <span className="text-red-500">*</span>
                  </label>

                  <CustomInputField<WalkinFormValues>
                    name="purpose"
                    placeholder="Meeting with local clients"
                    control={control}
                    required={true}
                  />
                </div>
              </div>

              {isOtherHost && (
                <div className="mt-4 border-t border-gray-100 pt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <CustomInputField<WalkinFormValues>
                    name="other_person_name"
                    label="Person to meet"
                    placeholder="Enter the person's name"
                    control={control}
                    rules={{ required: "Enter the name of the person you are meeting." }}
                  />
                  <CustomInputField<WalkinFormValues>
                    name="other_person_phone"
                    label="Phone"
                    placeholder="Enter their phone number"
                    type="tel"
                    control={control}
                    rules={{ required: "Enter the person's phone number." }}
                  />
                  <CustomInputField<WalkinFormValues>
                    name="other_person_email"
                    label="Email"
                    placeholder="Enter their email address"
                    type="email"
                    control={control}
                    required={false}
                    rules={{ pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "Enter a valid email address." } }}
                  />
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
                label="Phone Number"
                placeholder="+91 9876543210"
                control={control}
              />

              <CustomInputField<WalkinFormValues>
                name="email"
                type="email"
                label="Email Address"
                placeholder="rahul@gmail.com"
                control={control}
                onChange={onVisitorEmailChange}
              />

              {isWalkIn && showVisitorEmailVerification && (
                <div className="mt-3">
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
              Company Information {checkinConfig?.require_company !== false && <span className="text-rose-500">*</span>}
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <CustomInputField<WalkinFormValues>
                name="company"
                label="Company Name"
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
          </div>

          {/* Laptop (Walk-in only) */}
          {isWalkIn && (
            <div className="my-2 rounded-md border border-gray-200 overflow-hidden">
              <label className="flex items-center justify-between p-3 cursor-pointer">
                <div className="flex items-center gap-3">
                  <input type="checkbox" {...register("is_laptop")} />
                  <div className="flex items-center gap-2">
                    <Laptop className="text-purple-700 size-5" />
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-sm">Carrying a laptop?</p>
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
                      <p className="text-xs text-gray-500">Add laptop details</p>
                    </div>
                  </div>
                </div>
              </label>

              {hasLaptop && (
                <div className="border-t bg-purple-50 p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <CustomInputField<WalkinFormValues>
                      name="make"
                      label="Laptop Make"
                      placeholder="Dell"
                      control={control}
                      required={false}
                    />

                    <CustomInputField<WalkinFormValues>
                      name="model"
                      label="Laptop Model"
                      placeholder="Inspiron 15"
                      control={control}
                      required={false}
                    />
                  </div>

                  <CustomInputField<WalkinFormValues>
                    name="serial_no"
                    label="Serial Number"
                    placeholder="SN123456789"
                    control={control}
                    required={Boolean(checkinConfig?.require_laptop)}
                  />
                </div>
              )}
            </div>
          )}

          {/* Vehicle (Walk-in only) */}
          {isWalkIn && (
            <div className="rounded-md border border-gray-200 overflow-hidden">
              <label className="flex items-center justify-between p-3 cursor-pointer">
                <div className="flex items-center gap-3">
                  <input type="checkbox" {...register("is_vehicle")} />
                  <div className="flex items-center gap-2">
                    <Car className="text-blue-700 size-5" />
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-sm">Bringing a vehicle?</p>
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
                      <p className="text-xs text-gray-500">Add vehicle number</p>
                    </div>
                  </div>
                </div>
              </label>

              {hasVehicle && (
                <div className="border-t bg-blue-50 p-4">
                  <CustomInputField<WalkinFormValues>
                    name="vehicle_no"
                    label="Vehicle Registration Number"
                    placeholder="MH12AB1234"
                    control={control}
                    required={Boolean(checkinConfig?.require_vehicle)}
                  />
                </div>
              )}
            </div>
          )}

          {/* Government ID Proof (Walk-in only) */}
          {isWalkIn && (
            <div className="my-2 rounded-md border border-gray-200 overflow-hidden bg-white">
              <label className="flex items-center justify-between p-3 cursor-pointer">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={hasIdDoc}
                    disabled={Boolean(checkinConfig?.require_id_document)}
                    onChange={(e) => {
                      if (checkinConfig?.require_id_document) return;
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
                    className="size-4 rounded border-gray-300 accent-primary"
                  />
                  <div className="flex items-center gap-2">
                    <FileText className="text-emerald-700 size-5" />
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-sm">Providing Government ID Proof?</p>
                        {checkinConfig?.require_id_document ? (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-semibold text-rose-700">
                            Required
                          </span>
                        ) : (
                          <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[9px] font-medium text-gray-500">
                            Optional
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500">Aadhaar, PAN, DL, Passport, or other ID proof</p>
                    </div>
                  </div>
                </div>
              </label>

              {hasIdDoc && (
                <div className="border-t bg-emerald-50/40 p-4 space-y-3">
                <div className={`grid grid-cols-1 gap-3 ${idDocType === "other" ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-gray-700">
                      Select Document Type {checkinConfig?.require_id_document && <span className="text-rose-500">*</span>}
                    </label>
                    <select
                      {...register("id_document_type")}
                      onChange={(e) => {
                        const val = e.target.value as "none" | "passport" | "aadhaar" | "pan" | "driving_license" | "other";
                        setValue("id_document_type", val, { shouldValidate: true });
                        if (val === "none") {
                          setValue("id_document_name", "");
                          setValue("id_document_number", "");
                          onRemoveDocFile?.();
                        } else if (savedProfile?.id_document_type && val === savedProfile.id_document_type) {
                          if (savedProfile.id_document_name) {
                            setValue("id_document_name", savedProfile.id_document_name, { shouldValidate: true });
                          }
                          if (savedProfile.id_document_number) {
                            setValue("id_document_number", savedProfile.id_document_number, { shouldValidate: true });
                          }
                          onRemoveDocFile?.();
                        } else {
                          setValue("id_document_name", "");
                          setValue("id_document_number", "");
                          onRemoveDocFile?.();
                        }
                      }}
                      className="h-9 w-full rounded-md border border-gray-300 bg-white px-2.5 text-xs text-gray-900 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    >
                      {!checkinConfig?.require_id_document && (
                        <option value="none">No Document (Skip)</option>
                      )}
                      <option value="aadhaar">Aadhaar Card</option>
                      <option value="pan">PAN Card</option>
                      <option value="driving_license">Driving License</option>
                      <option value="passport">Passport</option>
                      <option value="other">Other</option>
                    </select>
                  </div>

                  {idDocType === "other" && (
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
                          : "Document Number"}{" "}
                        {checkinConfig?.require_id_document && <span className="text-rose-500">*</span>}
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
                              Document Photo or PDF {checkinConfig?.require_id_document && <span className="text-rose-500">*</span>}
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
