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

import { Laptop, Car } from "lucide-react";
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

// type AppointmentFormValues = z.infer<
//     typeof visitorSchema
// >;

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
    <FieldGroup className="max-w-xl">
      <FieldSet>
        <FieldGroup className="gap-2">
          {/* Employee Selection (Walk-in only) */}
          {isWalkIn && (
            <div className="border border-gray-200 p-4 rounded-xl">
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
              {isOtherHost && (
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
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

          {/* Purpose of Visit (Walk-in only) */}
          {isWalkIn && (
            <div className="border border-gray-200 p-4 rounded-xl">
              <h3 className="font-semibold text-sm mb-1">Purpose of visit</h3>

              <CustomInputField<WalkinFormValues>
                name="purpose"
                label="Purpose of visit"
                placeholder="Meeting with local clients"
                control={control}
                required={true}
              />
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
            <h3 className="font-semibold text-sm my-1">Company Information</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <CustomInputField<WalkinFormValues>
                name="company"
                label="Company Name"
                placeholder="Infosys"
                control={control}
                required={true}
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
              <label className="flex items-center gap-3 p-3 cursor-pointer">
                <input type="checkbox" {...register("is_laptop")} />
                <div className="flex items-center gap-2">
                  <Laptop className="text-purple-700" />
                  <div>
                    <p className="font-medium text-sm">Carrying a laptop?</p>
                    <p className="text-xs text-gray-500">Add laptop details</p>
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
                    required={false}
                  />
                </div>
              )}
            </div>
          )}

          {/* Vehicle (Walk-in only) */}
          {isWalkIn && (
            <div className="rounded-md border border-gray-200 overflow-hidden">
              <label className="flex items-center gap-3 p-3 cursor-pointer">
                <input type="checkbox" {...register("is_vehicle")} />
                <div className="flex items-center gap-2">
                  <Car className="text-blue-700" />
                  <div>
                    <p className="font-medium text-sm">Bringing a vehicle?</p>
                    <p className="text-xs text-gray-500">Add vehicle number</p>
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
                    required={false}
                  />
                </div>
              )}
            </div>
          )}
        </FieldGroup>
      </FieldSet>
    </FieldGroup>
  );
}
