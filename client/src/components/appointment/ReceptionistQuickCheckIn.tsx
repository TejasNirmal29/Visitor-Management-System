import { lazy, Suspense, useEffect, useRef, useState } from "react";
import OTPVerification from "@/components/OTPVerification";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSearchEmployeesQuery } from "@/lib/features/employee/employeeApi";
import {
  useCheckInPrescheduledAppointmentMutation,
  useLazySearchReceptionistVisitorsQuery,
  useLookupPrescheduledCheckInMutation,
  useReceptionistVisitorCheckInMutation,
  useSendPrescheduledCheckInOtpMutation,
  useSendReceptionistVisitorOtpMutation,
  useVerifyPrescheduledCheckInOtpMutation,
  useVerifyReceptionistVisitorOtpMutation,
  type PrescheduledCheckInMatch,
  type ReceptionistVisitorMatch,
} from "@/lib/features/visitor-check-in/visitorApi";
import { useGetOrganizationBranchesQuery } from "@/lib/features/branch/branchApi";
import { notify } from "@/lib/utils/toasts";
import { selectUser } from "@/lib/features/auth/authSlice";
import { useSelector } from "react-redux";
import { Check, Car, Laptop, Pencil, Search, UserRoundCheck, FileText, Trash2, Upload, FileCheck2, X } from "lucide-react";
import { resolveImageUrl } from "@/lib/utils/urlConfig";
import { compressImageFile } from "@/lib/utils/imageCompressor";
import { useGetMyOrganizationQuery, type CheckInFormConfig } from "@/lib/features/platform/platformApi";
import { PlatformTermsConsent, PLATFORM_TERMS_VERSION } from "@/components/visitor/PlatformTermsConsent";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const FaceCapture = lazy(() => import("@/components/visitor/FaceCapture"));

type Mode = "returning" | "prescheduled";

const errorMessage = (error: unknown, fallback: string) => {
  if (error && typeof error === "object" && "data" in error) {
    const data = (error as { data?: { message?: string } }).data;
    if (data?.message) return data.message;
  }
  return fallback;
};

function OtpPanel({
  otp,
  setOtp,
  onVerify,
  onResend,
  verifying,
  sending,
  verified,
  sent,
  emailProvided,
  targetEmail,
  isEmailEdited,
  mode,
  isEmailRequired = true,
}: {
  otp: string[];
  setOtp: React.Dispatch<React.SetStateAction<string[]>>;
  onVerify: () => void;
  onResend: () => void;
  verifying: boolean;
  sending: boolean;
  verified: boolean;
  sent: boolean;
  emailProvided?: boolean;
  targetEmail?: string;
  isEmailEdited?: boolean;
  mode?: Mode;
  isEmailRequired?: boolean;
}) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (seconds <= 0) return;
    const timer = window.setTimeout(
      () => setSeconds((value) => value - 1),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [seconds]);
  return (
    <section
      className="rounded-xl border bg-white p-4 space-y-3"
      aria-labelledby="checkin-otp-title"
    >
      <div>
        <h3 id="checkin-otp-title" className="font-semibold">
          Visitor email verification {!isEmailRequired && <span className="text-xs font-normal text-muted-foreground">(Optional)</span>}
        </h3>
        {!isEmailRequired && (
          <p className="text-xs text-amber-700 bg-amber-50 p-2 rounded-md border border-amber-200">
            Email verification is optional for this organization. You can send a code to verify the email, or proceed directly to complete check-in.
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          {isEmailEdited && targetEmail ? (
            <>
              Send a one-time code to the updated email (
              <span className="font-medium text-foreground">{targetEmail}</span>
              ). Because the email was edited, the verification code will be sent to this new address instead of the already existing saved email. The code is required to finish check-in.
            </>
          ) : mode === "returning" ? (
            targetEmail ? (
              <>
                Send a one-time code to the visitor’s saved email (
                <span className="font-medium text-foreground">{targetEmail}</span>
                ). The code is required to finish check-in.
              </>
            ) : (
              <>
                Send a one-time code to the visitor’s saved email. If not edited, the verification code goes to the already existing saved email; if edited (using the <strong>Edit</strong> button above), the code goes to that updated email. The code is required to finish check-in.
              </>
            )
          ) : (
            <>
              Send a one-time code to the visitor’s {targetEmail ? (
                <>
                  registered email (
                  <span className="font-medium text-foreground">{targetEmail}</span>
                  )
                </>
              ) : emailProvided ? (
                "current email address"
              ) : (
                "saved email"
              )}. The code is required to finish check-in.
            </>
          )}
        </p>
      </div>
      {!verified && !sent && (
        <Button
          type="button"
          disabled={sending}
          onClick={() => {
            onResend();
            setSeconds(30);
          }}
        >
          {sending ? "Sending code…" : "Send verification code"}
        </Button>
      )}
      {!verified && sent && (
        <p role="status" className="text-sm text-muted-foreground">
          {isEmailEdited && targetEmail ? (
            <>
              A code was sent to the updated email address (
              <span className="font-medium text-foreground">{targetEmail}</span>
              ).
            </>
          ) : targetEmail ? (
            <>
              A code was sent to{" "}
              <span className="font-medium text-foreground">{targetEmail}</span>.
            </>
          ) : (
            "A code was sent to the saved email address. The address is not shown here."
          )}
        </p>
      )}
      {!verified && sent && (
        <OTPVerification
          otp={otp}
          setOtp={setOtp}
          verifyOtpLoading={verifying}
          handleVerifyOtp={onVerify}
          handleResendOtp={() => {
            onResend();
            setSeconds(30);
          }}
          resendTimer={seconds}
          resendLoading={sending}
        />
      )}
      {verified && (
        <p role="status" className="text-sm font-medium text-green-800">
          Visitor email verified.
        </p>
      )}
    </section>
  );
}

type CurrentVisitValues = {
  employee_id: string;
  purpose: string;
  company: string;
  visitor_category: string;
  other_person_name: string;
  other_person_phone: string;
  other_person_email: string;
  is_laptop: boolean;
  has_no_laptop: boolean;
  make: string;
  model: string;
  serial_no: string;
  is_vehicle: boolean;
  has_no_vehicle: boolean;
  vehicle_no: string;
};

interface DeclarationsSectionProps {
  category?: string;
  setCategory?: (val: string) => void;
  isLaptop: boolean;
  setIsLaptop: (val: boolean) => void;
  hasNoLaptop?: boolean;
  setHasNoLaptop?: (val: boolean) => void;
  make: string;
  setMake: (val: string) => void;
  model: string;
  setModel: (val: string) => void;
  serial: string;
  setSerial: (val: string) => void;
  isVehicle: boolean;
  setIsVehicle: (val: boolean) => void;
  hasNoVehicle?: boolean;
  setHasNoVehicle?: (val: boolean) => void;
  vehicleNo: string;
  setVehicleNo: (val: string) => void;
  hasIdDoc: boolean;
  setHasIdDoc: (val: boolean) => void;
  idDocType: "none" | "passport" | "aadhaar" | "pan" | "driving_license" | "other";
  setIdDocType: (val: "none" | "passport" | "aadhaar" | "pan" | "driving_license" | "other") => void;
  idDocName: string;
  setIdDocName: (val: string) => void;
  idDocNumber: string;
  setIdDocNumber: (val: string) => void;
  docFile: File | null;
  docPreview: string | null;
  docInputRef: React.RefObject<HTMLInputElement | null>;
  onDocFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveDocFile: () => void;
  savedDocUrl?: string | null;
  savedDocType?: string | null;
  savedDocNumber?: string | null;
  checkinConfig?: CheckInFormConfig | null;
  onFieldChange?: () => void;
}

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

function DeclarationsSection({
  category,
  setCategory,
  isLaptop,
  setIsLaptop,
  hasNoLaptop,
  setHasNoLaptop,
  make,
  setMake,
  model,
  setModel,
  serial,
  setSerial,
  isVehicle,
  setIsVehicle,
  hasNoVehicle,
  setHasNoVehicle,
  vehicleNo,
  setVehicleNo,
  hasIdDoc,
  setHasIdDoc,
  idDocType,
  setIdDocType,
  idDocName,
  setIdDocName,
  idDocNumber,
  setIdDocNumber,
  docFile,
  docPreview,
  docInputRef,
  onDocFileChange,
  onRemoveDocFile,
  savedDocUrl,
  savedDocType,
  savedDocNumber,
  checkinConfig,
  onFieldChange,
}: DeclarationsSectionProps) {
  const isIdDocRequired = Boolean(checkinConfig?.require_id_document || checkinConfig?.require_id_document_upload);
  const isDocUploadRequired = Boolean(checkinConfig?.require_id_document_upload);
  const hasSavedDocOnFile = Boolean(savedDocUrl && idDocType && idDocType === savedDocType && !docFile);

  const enabledDefaultTypes = checkinConfig?.enabled_default_id_types ?? ["aadhaar", "pan", "driving_license", "passport"];
  const customIdTypes = checkinConfig?.custom_id_types ?? [];
  const isCustomSelected = idDocType === "other" && Boolean(idDocName && customIdTypes.includes(idDocName));
  const isGenericOther = idDocType === "other" && !isCustomSelected;
  const currentSelectValue = isCustomSelected ? `custom:${idDocName}` : (idDocType || "none");

  return (
    <div className="space-y-3">
      <fieldset className="grid gap-3 sm:grid-cols-3">
        <legend className="mb-2 text-sm font-medium">
          Current visit declarations
        </legend>
        <label className="flex items-center gap-2 rounded-md border p-3 text-sm cursor-pointer hover:border-primary/50 transition-colors">
          <input
            type="checkbox"
            checked={isLaptop}
            onChange={(e) => {
              const checked = e.target.checked;
              setIsLaptop(checked);
              setHasNoLaptop?.(!checked);
              if (!checked) {
                setMake("");
                setModel("");
                setSerial("");
              }
              onFieldChange?.();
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
            checked={isVehicle}
            onChange={(e) => {
              const checked = e.target.checked;
              setIsVehicle(checked);
              setHasNoVehicle?.(!checked);
              if (!checked) {
                setVehicleNo("");
              }
              onFieldChange?.();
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
              setHasIdDoc(checked);
              onFieldChange?.();
              if (checked) {
                const preferred = (savedDocType && savedDocType !== "none")
                  ? (savedDocType as any)
                  : "aadhaar";
                setIdDocType(preferred);
                if (savedDocType === preferred) {
                  if (savedDocNumber) setIdDocNumber(savedDocNumber);
                }
              } else {
                setIdDocType("none");
                setIdDocName("");
                setIdDocNumber("");
                onRemoveDocFile();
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

      {checkinConfig?.require_laptop && !isLaptop && (
        <label className="flex items-start gap-2.5 rounded-lg border border-amber-200/80 bg-amber-50/70 p-3 text-xs text-amber-950 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={Boolean(hasNoLaptop)}
            onChange={(e) => {
              const checked = e.target.checked;
              setHasNoLaptop?.(checked);
              if (!checked) {
                setIsLaptop(true);
              }
              onFieldChange?.();
            }}
            className="mt-0.5 size-4 rounded border-amber-400 text-maroon focus:ring-maroon"
          />
          <span>
            <strong>Visitor is not carrying a laptop</strong> into the premises. (Uncheck if visitor brought a laptop)
          </span>
        </label>
      )}

      {checkinConfig?.require_vehicle && !isVehicle && (
        <label className="flex items-start gap-2.5 rounded-lg border border-amber-200/80 bg-amber-50/70 p-3 text-xs text-amber-950 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={Boolean(hasNoVehicle)}
            onChange={(e) => {
              const checked = e.target.checked;
              setHasNoVehicle?.(checked);
              if (!checked) {
                setIsVehicle(true);
              }
              onFieldChange?.();
            }}
            className="mt-0.5 size-4 rounded border-amber-400 text-maroon focus:ring-maroon"
          />
          <span>
            <strong>Visitor arrived without a vehicle</strong> (on foot, taxi, drop-off, or public transit). (Uncheck if visitor brought a vehicle)
          </span>
        </label>
      )}

      {category !== undefined && setCategory && (
        <label className="block space-y-1 text-sm font-medium">
          Visitor Category{" "}
          {checkinConfig?.require_visitor_category ? (
            <span className="text-red-700">*</span>
          ) : (
            <span className="font-normal text-muted-foreground">(optional)</span>
          )}
          <select
            name="visitor_category"
            value={category || "guest"}
            onChange={(e) => {
              setCategory(e.target.value);
              onFieldChange?.();
            }}
            className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-gray-900 focus:border-maroon focus:outline-none focus:ring-1 focus:ring-maroon"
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
        </label>
      )}

      {isLaptop && (
        <div className="space-y-2">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-sm">
              Make
              <Input
                value={make}
                onChange={(e) => {
                  setMake(e.target.value);
                  onFieldChange?.();
                }}
                placeholder="Make (e.g. Dell, Apple)"
                className="bg-slate-50 border border-slate-150 rounded-md"
              />
            </label>
            <label className="space-y-1 text-sm">
              Model
              <Input
                value={model}
                onChange={(e) => {
                  setModel(e.target.value);
                  onFieldChange?.();
                }}
                placeholder="Model (e.g. Inspiron 15, Pro)"
                className="bg-slate-50 border border-slate-150 rounded-md"
              />
            </label>
            <label className="space-y-1 text-sm">
              Serial number {checkinConfig?.require_laptop && <span className="text-red-700">*</span>}
              <Input
                value={serial}
                onChange={(e) => {
                  setSerial(e.target.value);
                  onFieldChange?.();
                }}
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
                checked={Boolean(hasNoLaptop)}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setHasNoLaptop?.(checked);
                  if (checked) {
                    setIsLaptop(false);
                    setMake("");
                    setModel("");
                    setSerial("");
                  }
                  onFieldChange?.();
                }}
                className="size-3.5 rounded border-slate-300 text-maroon focus:ring-maroon"
              />
              <span>Visitor is not carrying a laptop</span>
            </label>
          )}
        </div>
      )}

      {isVehicle && (
        <div className="space-y-2">
          <label className="block space-y-1 text-sm">
            Vehicle registration {checkinConfig?.require_vehicle && <span className="text-red-700">*</span>}
            <Input
              value={vehicleNo}
              onChange={(e) => {
                setVehicleNo(e.target.value);
                onFieldChange?.();
              }}
              placeholder="Vehicle registration (e.g. MH12AB1234)"
              required={Boolean(checkinConfig?.require_vehicle)}
              className="bg-slate-50 border border-slate-150 rounded-md"
            />
          </label>
          {checkinConfig?.require_vehicle && (
            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={Boolean(hasNoVehicle)}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setHasNoVehicle?.(checked);
                  if (checked) {
                    setIsVehicle(false);
                    setVehicleNo("");
                  }
                  onFieldChange?.();
                }}
                className="size-3.5 rounded border-slate-300 text-maroon focus:ring-maroon"
              />
              <span>Visitor arrived without a vehicle (on foot, bicycle, taxi/cab, or public transport)</span>
            </label>
          )}
        </div>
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
                  onFieldChange?.();
                  if (val === "none") {
                    setIdDocType("none");
                    setIdDocName("");
                    setIdDocNumber("");
                    onRemoveDocFile();
                  } else if (val.startsWith("custom:")) {
                    const customName = val.slice(7);
                    setIdDocType("other");
                    setIdDocName(customName);
                    if (savedDocType === "other") {
                      if (savedDocNumber) setIdDocNumber(savedDocNumber);
                    } else {
                      setIdDocNumber("");
                    }
                    onRemoveDocFile();
                  } else if (val === "other") {
                    setIdDocType("other");
                    setIdDocName("");
                    setIdDocNumber("");
                    onRemoveDocFile();
                  } else {
                    const standardVal = val as "passport" | "aadhaar" | "pan" | "driving_license";
                    setIdDocType(standardVal);
                    setIdDocName("");
                    if (savedDocType && standardVal === savedDocType) {
                      if (savedDocNumber) setIdDocNumber(savedDocNumber);
                    } else {
                      setIdDocNumber("");
                    }
                    onRemoveDocFile();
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
                <Input
                  value={idDocName}
                  onChange={(e) => {
                    setIdDocName(e.target.value);
                    onFieldChange?.();
                  }}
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
                <Input
                  value={idDocNumber}
                  onChange={(e) => {
                    setIdDocNumber(e.target.value);
                    onFieldChange?.();
                  }}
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
                {savedDocType &&
                  idDocType === savedDocType &&
                  savedDocNumber && (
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

              {hasSavedDocOnFile ? (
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
  );
}

function CurrentVisitFields({
  values,
  onChange,
  hasIdDoc,
  setHasIdDoc,
  idDocType,
  setIdDocType,
  idDocName,
  setIdDocName,
  idDocNumber,
  setIdDocNumber,
  docFile,
  docPreview,
  docInputRef,
  onDocFileChange,
  onRemoveDocFile,
  savedDocUrl,
  savedDocType,
  savedDocNumber,
  checkinConfig,
  onFieldChange,
  branchName,
  otherBranches,
}: {
  values: CurrentVisitValues;
  onChange: (values: CurrentVisitValues) => void;
  hasIdDoc: boolean;
  setHasIdDoc: (val: boolean) => void;
  idDocType: "none" | "passport" | "aadhaar" | "pan" | "driving_license" | "other";
  setIdDocType: (val: "none" | "passport" | "aadhaar" | "pan" | "driving_license" | "other") => void;
  idDocName: string;
  setIdDocName: (val: string) => void;
  idDocNumber: string;
  setIdDocNumber: (val: string) => void;
  docFile: File | null;
  docPreview: string | null;
  docInputRef: React.RefObject<HTMLInputElement | null>;
  onDocFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveDocFile: () => void;
  savedDocUrl?: string | null;
  savedDocType?: string | null;
  savedDocNumber?: string | null;
  checkinConfig?: CheckInFormConfig | null;
  onFieldChange?: () => void;
  branchName?: string;
  otherBranches?: string[];
}) {
  const user = useSelector(selectUser);
  const [hostSearch, setHostSearch] = useState("");
  const [debouncedHost, setDebouncedHost] = useState("");
  const [otherHost, setOtherHost] = useState(false);
  const update = <K extends keyof CurrentVisitValues>(
    key: K,
    value: CurrentVisitValues[K],
  ) => onChange({ ...values, [key]: value });
  const employeesQuery = useSearchEmployeesQuery(
    { search: debouncedHost, slug: user?.slug ?? null },
    { skip: debouncedHost.trim().length < 2 },
  );
  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedHost(hostSearch.trim()),
      300,
    );
    return () => window.clearTimeout(timer);
  }, [hostSearch]);

  const hostOptions = employeesQuery.data?.data ?? [];
  return (
    <div className="space-y-4 rounded-xl border bg-white p-4">
      <h3 className="font-semibold">This visit</h3>
      <div className="space-y-2">
        <label htmlFor="quick-host-search">
          Host to meet <span className="text-red-600">*</span>
        </label>
        <Input
          id="quick-host-search"
          value={hostSearch}
          onChange={(event) => {
            setHostSearch(event.target.value);
            update("employee_id", "");
            setOtherHost(false);
          }}
          className="bg-slate-50 border border-slate-150 rounded-md"
          placeholder="Search by host name or email"
          autoComplete="off"
        />
        {employeesQuery.isFetching && (
          <p className="text-sm text-muted-foreground" role="status">
            Searching organization hosts…
          </p>
        )}
        {hostOptions.length > 0 && !values.employee_id && (
          <div
            className="max-h-44 overflow-auto rounded-md border"
            role="listbox"
            aria-label="Organization hosts"
          >
            {hostOptions.map((employee) => (
              <button
                key={employee.employee_id}
                type="button"
                role="option"
                aria-selected="false"
                className="block w-full border-b px-3 py-2 text-left hover:bg-muted"
                onClick={() => {
                  update("employee_id", employee.employee_id);
                  setHostSearch(
                    `${employee.first_name} ${employee.last_name}`.trim(),
                  );
                  setOtherHost(false);
                }}
              >
                <span className="block font-medium">
                  {employee.first_name} {employee.last_name}
                </span>
                <span className="text-xs text-muted-foreground">
                  {[
                    employee.department_name,
                    employee.position,
                    employee.branch_names && employee.branch_names.length ? employee.branch_names.join(", ") : null,
                    employee.email,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </button>
            ))}
          </div>
        )}
        {!employeesQuery.isFetching && hostOptions.length === 0 && debouncedHost.trim().length >= 2 && !values.employee_id && !otherHost && (
          <div className="rounded-lg border border-gray-200 bg-gray-50/70 p-3 text-center space-y-1.5">
            <p className="text-xs font-semibold text-gray-800">
              {branchName ? `No matching hosts found in ${branchName}.` : "No matching hosts found."}
            </p>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              {otherBranches && otherBranches.length > 0 ? (
                <>
                  Is this person located at another branch (e.g.{" "}
                  <span className="font-medium text-gray-700">
                    {otherBranches.slice(0, 2).join(", ")}
                    {otherBranches.length > 2 ? ", etc." : ""}
                  </span>
                  )? Try switching the Branch dropdown above, or click &quot;Other host&quot; below.
                </>
              ) : (
                <>Please check the spelling or click &quot;Other host&quot; below to enter host details manually.</>
              )}
            </p>
          </div>
        )}
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            update("employee_id", "other");
            setOtherHost(true);
            setHostSearch("Other host");
          }}
        >
          Other host
        </Button>
        {otherHost && (
          <div className="space-y-2.5 rounded-lg border border-amber-200/70 bg-amber-50/40 p-3.5">
            <div>
              <p className="text-xs font-semibold text-gray-800">
                Host Details <span className="font-normal text-muted-foreground">(Person the visitor is meeting)</span>
              </p>
              <p className="text-[11px] text-muted-foreground">
                Please enter the contact details of the host or employee at the organization the visitor is here to meet.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm font-medium">
                <span>Host / Person Name <span className="text-red-600">*</span></span>
                <Input
                  value={values.other_person_name}
                  onChange={(e) => update("other_person_name", e.target.value)}
                  placeholder="Enter host's full name"
                  className="bg-white border border-slate-200 rounded-md"
                  required
                />
              </label>
              <label className="space-y-1 text-sm font-medium">
                <span>Host Phone Number <span className="text-red-600">*</span></span>
                <Input
                  type="tel"
                  value={values.other_person_phone}
                  onChange={(e) => update("other_person_phone", e.target.value)}
                  placeholder="Enter host's phone number"
                  className="bg-white border border-slate-200 rounded-md"
                  required
                />
              </label>
              <label className="space-y-1 text-sm font-medium sm:col-span-2">
                <span>Host Email Address (optional)</span>
                <Input
                  type="email"
                  value={values.other_person_email}
                  onChange={(e) => update("other_person_email", e.target.value)}
                  placeholder="Enter host's email address"
                  className="bg-white border border-slate-200 rounded-md"
                />
              </label>
            </div>
          </div>
        )}
        {!values.employee_id && checkinConfig?.require_host !== false && (
          <p className="text-xs text-amber-800">
            Choose a host before check-in.
          </p>
        )}
      </div>
      <label className="block space-y-1 text-sm font-medium">
        Purpose of visit{" "}
        {checkinConfig?.require_purpose !== false ? (
          <span className="text-red-600">*</span>
        ) : (
          <span className="font-normal text-muted-foreground">(optional)</span>
        )}
        <Input
          value={values.purpose}
          onChange={(e) => update("purpose", e.target.value)}
          className="bg-slate-50 border border-slate-150 rounded-md"
          maxLength={500}
          required={checkinConfig?.require_purpose !== false}
        />
      </label>
      <label className="block space-y-1 text-sm font-medium">
        Company{" "}
        {values.company.trim() ? (
          <span className="font-normal text-muted-foreground">
            (saved visitor profile)
          </span>
        ) : checkinConfig?.require_company !== false ? (
          <span className="text-red-700">(required)</span>
        ) : (
          <span className="font-normal text-muted-foreground">(optional)</span>
        )}
        <Input
          value={values.company}
          onChange={(e) => update("company", e.target.value)}
          required={checkinConfig?.require_company !== false}
          maxLength={120}
          className="bg-slate-50 border border-slate-150 rounded-md"
        />
        {checkinConfig?.require_company !== false && (
          <label className="flex items-center gap-2 pt-1 text-xs text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={values.company === "Individual / Personal"}
              onChange={(e) => {
                if (e.target.checked) {
                  update("company", "Individual / Personal");
                } else if (values.company === "Individual / Personal") {
                  update("company", "");
                }
              }}
              className="size-3.5 rounded border-slate-300 text-maroon focus:ring-maroon"
            />
            <span>Visiting in a Personal / Individual capacity</span>
          </label>
        )}
      </label>

      <label className="block space-y-1 text-sm font-medium">
        Visitor Category{" "}
        {checkinConfig?.require_visitor_category ? (
          <span className="text-red-700">*</span>
        ) : (
          <span className="font-normal text-muted-foreground">(optional)</span>
        )}
        <select
          name="visitor_category"
          value={values.visitor_category || "guest"}
          onChange={(e) => update("visitor_category", e.target.value)}
          className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-gray-900 focus:border-maroon focus:outline-none focus:ring-1 focus:ring-maroon"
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
      </label>

      <DeclarationsSection
        isLaptop={values.is_laptop}
        setIsLaptop={(val) => {
          update("is_laptop", val);
          if (val) update("has_no_laptop", false);
        }}
        hasNoLaptop={values.has_no_laptop}
        setHasNoLaptop={(val) => {
          update("has_no_laptop", val);
          if (val) update("is_laptop", false);
        }}
        make={values.make}
        setMake={(val) => update("make", val)}
        model={values.model}
        setModel={(val) => update("model", val)}
        serial={values.serial_no}
        setSerial={(val) => update("serial_no", val)}
        isVehicle={values.is_vehicle}
        setIsVehicle={(val) => {
          update("is_vehicle", val);
          if (val) update("has_no_vehicle", false);
        }}
        hasNoVehicle={values.has_no_vehicle}
        setHasNoVehicle={(val) => {
          update("has_no_vehicle", val);
          if (val) update("is_vehicle", false);
        }}
        vehicleNo={values.vehicle_no}
        setVehicleNo={(val) => update("vehicle_no", val)}
        hasIdDoc={hasIdDoc}
        setHasIdDoc={setHasIdDoc}
        idDocType={idDocType}
        setIdDocType={setIdDocType}
        idDocName={idDocName}
        setIdDocName={setIdDocName}
        idDocNumber={idDocNumber}
        setIdDocNumber={setIdDocNumber}
        docFile={docFile}
        docPreview={docPreview}
        docInputRef={docInputRef}
        onDocFileChange={onDocFileChange}
        onRemoveDocFile={onRemoveDocFile}
        savedDocUrl={savedDocUrl}
        savedDocType={savedDocType}
        savedDocNumber={savedDocNumber}
        checkinConfig={checkinConfig}
        onFieldChange={onFieldChange}
      />
    </div>
  );
}

export default function ReceptionistQuickCheckIn({
  mode,
  checkinConfig,
}: {
  mode: Mode;
  checkinConfig?: CheckInFormConfig | null;
}) {
  const { data: myOrg } = useGetMyOrganizationQuery(undefined, { skip: Boolean(checkinConfig) });
  const effectiveConfig = checkinConfig ?? myOrg?.checkin_form_config ?? null;
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedVisitor, setSelectedVisitor] =
    useState<ReceptionistVisitorMatch | null>(null);
  const [visitorMatches, setVisitorMatches] = useState<
    ReceptionistVisitorMatch[]
  >([]);
  const [visitorPage, setVisitorPage] = useState(1);
  const [visitorTotal, setVisitorTotal] = useState(0);
  const [hasSearched, setHasSearched] = useState(false);
  const [appointmentRef, setAppointmentRef] = useState("");
  const [appointment, setAppointment] =
    useState<PrescheduledCheckInMatch | null>(null);
  const [identityConfirmed, setIdentityConfirmed] = useState(false);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [verified, setVerified] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [currentVisitorEmail, setCurrentVisitorEmail] = useState("");
  const [editEmailDialogOpen, setEditEmailDialogOpen] = useState(false);
  const [tempEmail, setTempEmail] = useState("");
  const [branchId, setBranchId] = useState("");
  const [gateId, setGateId] = useState("");
  const [isLaptop, setIsLaptop] = useState(false);
  const [hasNoLaptop, setHasNoLaptop] = useState(false);
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [serial, setSerial] = useState("");
  const [isVehicle, setIsVehicle] = useState(false);
  const [hasNoVehicle, setHasNoVehicle] = useState(false);
  const [vehicleNo, setVehicleNo] = useState("");
  const [hasIdDoc, setHasIdDoc] = useState(false);
  const [idDocType, setIdDocType] = useState<"none" | "passport" | "aadhaar" | "pan" | "driving_license" | "other">("none");
  const [idDocName, setIdDocName] = useState("");
  const [idDocNumber, setIdDocNumber] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docPreview, setDocPreview] = useState<string | null>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  const handleDocFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;

    let file = rawFile;
    if (rawFile.type.startsWith("image/")) {
      file = await compressImageFile(rawFile);
    }

    if (file.size > 5 * 1024 * 1024) {
      notify.error("Document file size must be less than 5 MB");
      return;
    }
    setDocFile(file);
    if (file.type.startsWith("image/")) {
      setDocPreview(URL.createObjectURL(file));
    } else {
      setDocPreview(null);
    }
    idempotencyKey.current = crypto.randomUUID();
  };

  const handleRemoveDocFile = () => {
    setDocFile(null);
    setDocPreview(null);
    if (docInputRef.current) docInputRef.current.value = "";
    idempotencyKey.current = crypto.randomUUID();
  };

  useEffect(() => {
    if (effectiveConfig?.require_id_document || effectiveConfig?.require_id_document_upload) {
      setHasIdDoc(true);
      setIdDocType((prev) => (prev && prev !== "none" ? prev : "aadhaar"));
    }
    if (effectiveConfig?.require_laptop) {
      setIsLaptop(true);
      setVisitFields((v) => ({ ...v, is_laptop: true }));
    }
    if (effectiveConfig?.require_vehicle) {
      setIsVehicle(true);
      setVisitFields((v) => ({ ...v, is_vehicle: true }));
    }
  }, [effectiveConfig, mode]);
  const [visitFields, setVisitFields] = useState<CurrentVisitValues>({
    employee_id: "",
    purpose: "",
    company: "",
    visitor_category: "guest",
    other_person_name: "",
    other_person_phone: "",
    other_person_email: "",
    is_laptop: false,
    has_no_laptop: false,
    make: "",
    model: "",
    serial_no: "",
    is_vehicle: false,
    has_no_vehicle: false,
    vehicle_no: "",
  });
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);
  const [platformTermsAccepted, setPlatformTermsAccepted] = useState(false);
  const [prescheduledCategory, setPrescheduledCategory] = useState<string>("guest");
  const [complianceFiles, setComplianceFiles] = useState<Record<string, File>>({});
  const [compliancePreviews, setCompliancePreviews] = useState<Record<string, string>>({});
  const complianceInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const handleComplianceFileChange = async (docId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;

    let file = rawFile;
    if (rawFile.type.startsWith("image/")) {
      file = await compressImageFile(rawFile);
    }

    if (file.size > 5 * 1024 * 1024) {
      notify.error("Compliance document file must be 5 MB or smaller");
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
  const lock = useRef(false);
  const idempotencyKey = useRef(crypto.randomUUID());
  const [searchVisitors, searchState] =
    useLazySearchReceptionistVisitorsQuery();
  const [lookupAppointment, lookupState] =
    useLookupPrescheduledCheckInMutation();
  const [sendVisitorOtp, sendVisitorState] =
    useSendReceptionistVisitorOtpMutation();
  const [verifyVisitorOtp, verifyVisitorState] =
    useVerifyReceptionistVisitorOtpMutation();
  const [submitVisitorCheckIn, visitorSubmitState] =
    useReceptionistVisitorCheckInMutation();
  const [sendAppointmentOtp, sendAppointmentState] =
    useSendPrescheduledCheckInOtpMutation();
  const [verifyAppointmentOtp, verifyAppointmentState] =
    useVerifyPrescheduledCheckInOtpMutation();
  const [submitAppointmentCheckIn, appointmentSubmitState] =
    useCheckInPrescheduledAppointmentMutation();
  const busy = visitorSubmitState.isLoading || appointmentSubmitState.isLoading;
  const user = useSelector(selectUser);
  const isBranchManager = user?.role === "user" && user.branch_access_role === "branch_admin" && Boolean(user.branch_id);
  const { data: branchResponse } = useGetOrganizationBranchesQuery();
  const branches = (branchResponse?.data?.branches ?? []).filter((branch) =>
    branch.is_active && (!isBranchManager || branch.id === user?.branch_id),
  );
  const currentBranch = branches.find((branch) => branch.id === branchId) ?? branches[0];
  const activeGates = (currentBranch?.gates ?? []).filter((gate) => gate.is_active);
  const currentMembership = currentBranch?.members.find((member) => member.user_id === user?.id);

  useEffect(() => {
    if (!branches.length) {
      setBranchId("");
      setGateId("");
      return;
    }
    if (!branches.some((branch) => branch.id === branchId)) setBranchId(branches[0].id);
  }, [branchId, branches]);

  useEffect(() => {
    if (!activeGates.some((gate) => gate.id === gateId)) setGateId("");
  }, [activeGates, gateId]);

  useEffect(() => {
    if (!gateId && currentMembership?.gate_ids.length === 1) {
      const usualGate = currentMembership.gate_ids[0];
      if (activeGates.some((gate) => gate.id === usualGate)) setGateId(usualGate);
    }
  }, [activeGates, currentMembership, gateId]);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      300,
    );
    return () => window.clearTimeout(timer);
  }, [search]);

  const doVisitorSearch = async (page = 1) => {
    try {
      const result = await searchVisitors({
        search: debouncedSearch || search,
        page,
        limit: 10,
      }).unwrap();
      setVisitorMatches((current) =>
        page === 1 ? result.data.data : [...current, ...result.data.data],
      );
      setVisitorTotal(result.data.pagination.total);
      setVisitorPage(page);
      setHasSearched(true);
    } catch (error) {
      notify.error(errorMessage(error, "Visitor search failed. Try again."));
    }
  };
  const selectVisitor = (visitor: ReceptionistVisitorMatch) => {
    idempotencyKey.current = crypto.randomUUID();
    setSelectedVisitor(visitor);
    setIdentityConfirmed(false);
    setVerified(false);
    setOtpSent(false);
    setCurrentVisitorEmail("");
    setOtp(["", "", "", "", "", ""]);
    setSearch("");
    setCapturedFile(null);
    setCapturedImage(null);
    setDocFile(null);
    setDocPreview(null);
    if (docInputRef.current) docInputRef.current.value = "";

    const isIdDocRequired = Boolean(effectiveConfig?.require_id_document || effectiveConfig?.require_id_document_upload);
    const savedDocType = visitor.id_document_type && visitor.id_document_type !== "none" ? (visitor.id_document_type as any) : null;
    if (savedDocType || isIdDocRequired) {
      setHasIdDoc(true);
      setIdDocType(savedDocType || "aadhaar");
      setIdDocName(visitor.id_document_name || "");
      setIdDocNumber(visitor.id_document_number || "");
    } else {
      setHasIdDoc(false);
      setIdDocType("none");
      setIdDocName("");
      setIdDocNumber("");
    }

    setVisitFields((values) => ({
      ...values,
      company: visitor.company ?? "",
      visitor_category: (visitor as any).visitor_category || effectiveConfig?.default_visitor_category || "guest",
      employee_id: "",
      purpose: "",
      is_laptop: Boolean(effectiveConfig?.require_laptop),
      has_no_laptop: false,
      is_vehicle: Boolean(effectiveConfig?.require_vehicle),
      has_no_vehicle: false,
      make: "",
      model: "",
      serial_no: "",
      vehicle_no: "",
    }));
  };
  const lookupPrescheduled = async () => {
    try {
      const result = await lookupAppointment({
        reference: appointmentRef.trim(),
      }).unwrap();
      idempotencyKey.current = crypto.randomUUID();
      const appt = result.data;
      setAppointment(appt);
      setPrescheduledCategory((appt as any).visitor_category || effectiveConfig?.default_visitor_category || "guest");
      if (appt.branch_id) setBranchId(appt.branch_id);
      setGateId("");
      setIdentityConfirmed(false);
      setVerified(false);
      setOtpSent(false);
      setOtp(["", "", "", "", "", ""]);
      setCapturedFile(null);
      setCapturedImage(null);
      setDocFile(null);
      setDocPreview(null);
      if (docInputRef.current) docInputRef.current.value = "";

      const isIdDocRequired = Boolean(effectiveConfig?.require_id_document || effectiveConfig?.require_id_document_upload);
      const savedDocType = appt.id_document_type && appt.id_document_type !== "none" ? (appt.id_document_type as any) : null;
      if (savedDocType || isIdDocRequired) {
        setHasIdDoc(true);
        setIdDocType(savedDocType || "aadhaar");
        setIdDocName(appt.id_document_name || "");
        setIdDocNumber(appt.id_document_number || "");
      } else {
        setHasIdDoc(false);
        setIdDocType("none");
        setIdDocName("");
        setIdDocNumber("");
      }

      setIsLaptop(false);
      setHasNoLaptop(false);
      setMake("");
      setModel("");
      setSerial("");
      setIsVehicle(false);
      setHasNoVehicle(false);
      setVehicleNo("");
    } catch (error) {
      setAppointment(null);
      notify.error(errorMessage(error, "No matching appointment was found."));
    }
  };

  const sendCode = async () => {
    try {
      if (mode === "returning" && selectedVisitor) {
        if (currentVisitorEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(currentVisitorEmail.trim())) {
          notify.error("Enter a valid current email address.");
          return;
        }
        await sendVisitorOtp({
          visitorId: selectedVisitor.visitor_id,
          ...(currentVisitorEmail.trim() ? { email: currentVisitorEmail.trim() } : {}),
        }).unwrap();
      } else if (mode === "prescheduled" && appointment)
        await sendAppointmentOtp({
          appointmentId: appointment.appointment_id,
        }).unwrap();
      else return;
      setOtpSent(true);
      setOtp(["", "", "", "", "", ""]);
      setVerified(false);
      const activeEmail = currentVisitorEmail.trim() || (mode === "returning" ? selectedVisitor?.email : (appointment?.visitor_email || appointment?.email));
      notify.success(currentVisitorEmail.trim()
        ? `Verification code sent to ${currentVisitorEmail.trim()}. It will replace the saved email after check-in.`
        : activeEmail
          ? `Verification code sent to ${activeEmail}.`
          : "Verification code sent to the visitor’s already existing saved email.");
    } catch (error) {
      notify.error(
        errorMessage(error, "Could not send the verification code."),
      );
    }
  };
  const verifyCode = async () => {
    try {
      if (mode === "returning" && selectedVisitor)
        await verifyVisitorOtp({
          visitorId: selectedVisitor.visitor_id,
          otp: otp.join(""),
          ...(currentVisitorEmail.trim() ? { email: currentVisitorEmail.trim() } : {}),
        }).unwrap();
      else if (mode === "prescheduled" && appointment)
        await verifyAppointmentOtp({
          appointmentId: appointment.appointment_id,
          otp: otp.join(""),
        }).unwrap();
      else return;
      setVerified(true);
      notify.success("Visitor email verified.");
    } catch (error) {
      notify.error(
        errorMessage(error, "Verification code could not be accepted."),
      );
    }
  };
  const getCurrentVisitValues = () => {
    return visitFields;
  };
  const submit = async () => {
    if (lock.current || busy) return;
    const isEmailRequired = effectiveConfig?.require_email !== false;
    if (!identityConfirmed || (isEmailRequired && !verified)) {
      notify.error(
        isEmailRequired
          ? "Confirm the visitor and verify their email before check-in."
          : "Confirm the visitor identity before check-in.",
      );
      return;
    }
    const isPhotoRequired = effectiveConfig?.require_visitor_photo !== false;
    if (isPhotoRequired && !capturedFile) {
      notify.error("A visitor photo is required. Please capture a current photo before check-in.");
      return;
    }
    if (mode === "returning" && !branchId) {
      notify.error("Select an active branch before checking in.");
      return;
    }
    const isHostRequired = effectiveConfig?.require_host !== false;
    const isPurposeRequired = effectiveConfig?.require_purpose !== false;
    if (
      mode === "returning" &&
      ((isHostRequired && !visitFields.employee_id) ||
        (visitFields.employee_id === "other" &&
          !(
            visitFields.other_person_name.trim() &&
            visitFields.other_person_phone.trim()
          )) ||
        (isPurposeRequired && !visitFields.purpose.trim()))
    ) {
      notify.error("Choose a host and enter required visit details.");
      return;
    }
    const isCompanyRequired = effectiveConfig?.require_company !== false;
    if (mode === "returning" && isCompanyRequired && !visitFields.company.trim()) {
      notify.error("Company name is required by organization policy.");
      return;
    }
    if (effectiveConfig?.require_laptop) {
      const laptopProvided = mode === "returning"
        ? ((visitFields.is_laptop && Boolean(visitFields.serial_no?.trim())) || visitFields.has_no_laptop)
        : ((isLaptop && Boolean(serial.trim())) || hasNoLaptop);
      if (!laptopProvided) {
        notify.error("Please provide laptop serial number or confirm visitor is not carrying one.");
        return;
      }
    }
    if (effectiveConfig?.require_vehicle) {
      const vehicleProvided = mode === "returning"
        ? ((visitFields.is_vehicle && Boolean(visitFields.vehicle_no?.trim())) || visitFields.has_no_vehicle)
        : ((isVehicle && Boolean(vehicleNo.trim())) || hasNoVehicle);
      if (!vehicleProvided) {
        notify.error("Please provide vehicle registration number or confirm visitor brought no vehicle.");
        return;
      }
    }
    const savedDocOnFile = Boolean(
      (mode === "returning" ? selectedVisitor?.id_document_url : appointment?.id_document_url) &&
      idDocType &&
      idDocType === (mode === "returning" ? selectedVisitor?.id_document_type : appointment?.id_document_type)
    );
    const isIdDocRequired = Boolean(effectiveConfig?.require_id_document || effectiveConfig?.require_id_document_upload);
    const isDocUploadRequired = Boolean(effectiveConfig?.require_id_document_upload);
    if (isIdDocRequired) {
      if (!idDocType || idDocType === "none" || !idDocNumber.trim() || (idDocType === "other" && !idDocName.trim())) {
        notify.error("An ID document (type, name, and number) is required by organization policy.");
        return;
      }
    }
    if (isDocUploadRequired) {
      if (!docFile && !savedDocOnFile) {
        notify.error("Please upload or take a photo of the ID document.");
        return;
      }
    }
    if (idDocType === "other" && !idDocName.trim()) {
      notify.error("Enter the document name for the other ID proof.");
      return;
    }
    if (effectiveConfig?.require_disclaimer && !disclaimerAccepted) {
      notify.error("Please review and accept the visitor safety declaration before check-in.");
      return;
    }
    if (!platformTermsAccepted) {
      notify.error("Please read and accept Visit MI's Terms & Conditions before check-in.");
      return;
    }
    if (effectiveConfig?.require_compliance_documents && effectiveConfig.compliance_documents?.length) {
      for (const slot of effectiveConfig.compliance_documents) {
        if (slot.is_mandatory) {
          const hasNewUpload = Boolean(complianceFiles[slot.id]);
          const savedDocs = selectedVisitor?.compliance_documents ?? appointment?.compliance_documents;
          const hasExisting = Boolean(savedDocs?.some((d) => (d.document_id === slot.id || d.id === slot.id) && d.file_url));
          if (!hasNewUpload && !hasExisting) {
            notify.error(`Please upload the required compliance document: ${slot.name}`);
            return;
          }
        }
      }
    }
    lock.current = true;
    const formData = new FormData();
    formData.append("disclaimer_accepted", String(Boolean(disclaimerAccepted)));
    formData.append("platform_terms_accepted", String(Boolean(platformTermsAccepted)));
    formData.append("platform_terms_version", PLATFORM_TERMS_VERSION);
    if (mode !== "returning" && otp.join("").trim()) formData.append("visitor_otp", otp.join(""));
    if (capturedFile) {
      formData.append("visitor_photo", capturedFile);
    }
    if (mode === "returning" && branchId) formData.append("branch_id", branchId);
    if (gateId) formData.append("gate_id", gateId);
    if (mode === "returning") {
      const visit = getCurrentVisitValues();
      const hasLaptopDetails = !visit.has_no_laptop && Boolean(visit.is_laptop && visit.serial_no?.trim());
      const hasVehicleDetails = !visit.has_no_vehicle && Boolean(visit.is_vehicle && visit.vehicle_no?.trim());
      Object.entries({
        ...visit,
        is_laptop: hasLaptopDetails,
        make: visit.has_no_laptop ? "" : visit.make,
        model: visit.has_no_laptop ? "" : visit.model,
        serial_no: visit.has_no_laptop ? "" : visit.serial_no,
        is_vehicle: hasVehicleDetails,
        vehicle_no: visit.has_no_vehicle ? "" : visit.vehicle_no,
        has_no_laptop: visit.has_no_laptop,
        has_no_vehicle: visit.has_no_vehicle,
        has_no_company: visit.company === "Individual / Personal",
      }).forEach(([key, value]) =>
        formData.append(key, String(value)),
      );
      if (currentVisitorEmail.trim()) {
        formData.append("visitor_email", currentVisitorEmail.trim());
      }
    } else {
      const hasLaptopDetails = !hasNoLaptop && Boolean(isLaptop && serial.trim());
      const hasVehicleDetails = !hasNoVehicle && Boolean(isVehicle && vehicleNo.trim());
      Object.entries({
        is_laptop: hasLaptopDetails,
        make: hasNoLaptop ? "" : make,
        model: hasNoLaptop ? "" : model,
        serial_no: hasNoLaptop ? "" : serial,
        is_vehicle: hasVehicleDetails,
        vehicle_no: hasNoVehicle ? "" : vehicleNo,
        has_no_laptop: hasNoLaptop,
        has_no_vehicle: hasNoVehicle,
        visitor_category: prescheduledCategory || (appointment as any)?.visitor_category || "guest",
      }).forEach(([key, value]) => formData.append(key, String(value)));
    }
    if (idDocType && idDocType !== "none") {
      formData.append("id_document_type", idDocType);
      if (idDocType === "other" && idDocName.trim()) {
        formData.append("id_document_name", idDocName.trim());
      }
      if (idDocNumber.trim()) {
        formData.append("id_document_number", idDocNumber.trim());
      }
      if (docFile) {
        formData.append("id_document_photo", docFile);
      }
    }

    // ── Compliance Documents Logic ───────────────
    if (effectiveConfig?.require_compliance_documents && effectiveConfig.compliance_documents?.length) {
      Object.entries(complianceFiles).forEach(([docId, file]) => {
        if (file) {
          formData.append(`compliance_file_${docId}`, file);
        }
      });
      const savedDocs = selectedVisitor?.compliance_documents ?? appointment?.compliance_documents;
      if (savedDocs?.length) {
        const retainedDocs = savedDocs.filter((d) => !complianceFiles[d.document_id || d.id!]);
        if (retainedDocs.length > 0) {
          formData.append("existing_compliance_documents", JSON.stringify(retainedDocs));
        }
      }
    }

    try {
      if (mode === "returning" && selectedVisitor)
        await submitVisitorCheckIn({
          visitorId: selectedVisitor.visitor_id,
          formData,
          idempotencyKey: idempotencyKey.current,
        }).unwrap();
      else if (mode === "prescheduled" && appointment)
        await submitAppointmentCheckIn({
          appointmentId: appointment.appointment_id,
          formData,
          idempotencyKey: idempotencyKey.current,
        }).unwrap();
      notify.success(
        mode === "returning"
          ? "Returning visitor checked in."
          : "Prescheduled visitor checked in.",
      );
      setSelectedVisitor(null);
      setSearch("");
      setDebouncedSearch("");
      setVisitorMatches([]);
      setVisitorPage(1);
      setVisitorTotal(0);
      setHasSearched(false);
      setCurrentVisitorEmail("");
      setAppointment(null);
      setVerified(false);
      setOtpSent(false);
      setIdentityConfirmed(false);
      setCapturedFile(null);
      setCapturedImage(null);
      setDocFile(null);
      setDocPreview(null);
      if (docInputRef.current) docInputRef.current.value = "";
      setHasIdDoc(false);
      setIdDocType("none");
      setIdDocName("");
      setIdDocNumber("");
      setIsLaptop(false);
      setMake("");
      setModel("");
      setSerial("");
      setIsVehicle(false);
      setVehicleNo("");
      setDisclaimerAccepted(false);
      setPlatformTermsAccepted(false);
      setComplianceFiles({});
      setCompliancePreviews({});
      setOtp(["", "", "", "", "", ""]);
      idempotencyKey.current = crypto.randomUUID();
    } catch (error) {
      const message = errorMessage(error, "");
      if (mode === "returning" && message.toLowerCase().includes("email verification expired")) {
        setVerified(false);
        setOtpSent(false);
        setOtp(["", "", "", "", "", ""]);
        notify.error(`${message} Your entered details and captured photo are still here.`);
        return;
      }
      notify.error(
        errorMessage(
          error,
          "Check-in failed. Refresh and verify the appointment status.",
        ),
      );
    } finally {
      lock.current = false;
    }
  };

  const visitorData = visitorMatches;
  const identity =
    mode === "returning" && selectedVisitor ? selectedVisitor : null;
  const scheduledIdentity =
    mode === "prescheduled" && appointment ? appointment : null;
  const photo = identity?.photo ?? scheduledIdentity?.visitor_photo;
  const appointmentEligible =
    mode !== "prescheduled" || scheduledIdentity?.check_in_eligible === true;

  return (
    <div className="max-w-3xl space-y-5 rounded-xl border bg-muted/20 p-4 sm:p-6">
      {mode === "returning" ? (
        <>
          <header>
            <h2 className="text-xl font-semibold">Returning visitor</h2>
            <p className="text-sm text-muted-foreground">
              Search this organization’s saved profiles. Phone/name search only
              helps locate a profile; email OTP is still required. Visitors can
              provide a new email if they no longer use the saved one.
            </p>
          </header>
          <div className="flex gap-2">
            <label className="sr-only" htmlFor="visitor-search">
              Search by visitor name, phone, or visitor ID
            </label>
            <Input
              id="visitor-search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setVisitorMatches([]);
                setVisitorTotal(0);
                setSelectedVisitor(null);
                setHasSearched(false);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void doVisitorSearch(1);
                }
              }}
              placeholder="Name, phone (7+ digits), or visitor ID"
            />
            <Button
              type="button"
              onClick={() => void doVisitorSearch(1)}
              disabled={searchState.isLoading}
            >
              <Search className="mr-2 size-4" aria-hidden="true" />
              Search
            </Button>
          </div>
          {searchState.isLoading && (
            <p role="status">Searching organization visitors…</p>
          )}
          {searchState.isError && (
            <p role="alert" className="text-sm text-red-800">
              Could not load matches. Search again.
            </p>
          )}
          {visitorData.length > 0 && !selectedVisitor && (
            <div className="space-y-2" aria-label="Visitor matches">
              <p className="px-1 text-xs font-medium text-muted-foreground" aria-live="polite">
                Showing {visitorMatches.length} of {visitorTotal} matching {visitorTotal === 1 ? "visitor" : "visitors"}
              </p>
              <ul className="max-h-96 space-y-2 overflow-y-auto overscroll-contain rounded-lg border border-slate-200 bg-slate-50/60 p-2 sm:max-h-[28rem]" aria-label="Matching visitors">
                {visitorData.map((visitor) => (
                  <li key={visitor.visitor_id} className="list-none">
                    <button
                      type="button"
                      onClick={() => selectVisitor(visitor)}
                      className="flex w-full min-w-0 items-start gap-3 rounded-lg border border-slate-200 bg-white p-3 text-left transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:items-center"
                    >
                    {resolveImageUrl(visitor.photo) ? (
                      <img
                        className="size-12 shrink-0 rounded-full object-cover"
                        src={resolveImageUrl(visitor.photo)}
                        alt=""
                      />
                    ) : (
                      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-muted">
                        <UserRoundCheck aria-hidden="true" />
                      </span>
                    )}
                    <span className="min-w-0 flex-1 break-words">
                      <strong className="block break-words">
                        {visitor.first_name} {visitor.last_name}
                      </strong>
                      {visitor.is_blacklisted && <span role="alert" className="block text-xs font-bold text-red-700">Blacklisted · Do not allow entry</span>}
                      <span className="block break-words text-sm text-muted-foreground">
                        Phone {visitor.phone_masked || visitor.phone}{visitor.email ? ` · ${visitor.email}` : ""} · {visitor.last_appointment_status.replaceAll("_", " ")}
                      </span>
                      {visitor.last_visit_at && (
                        <span className="block break-words text-xs text-muted-foreground">
                          Last visit {new Date(visitor.last_visit_at).toLocaleString()}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 self-center text-sm font-medium text-primary">Select</span>
                    </button>
                  </li>
                ))}
                {searchState.isLoading && visitorMatches.length > 0 && (
                  <li className="list-none px-3 py-2 text-center text-sm text-muted-foreground" role="status">Loading more matches…</li>
                )}
              </ul>
              {visitorMatches.length < visitorTotal && (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  disabled={searchState.isLoading}
                  onClick={() => void doVisitorSearch(visitorPage + 1)}
                >
                  {searchState.isLoading ? "Loading matches…" : `Load more matches (${visitorMatches.length} of ${visitorTotal})`}
                </Button>
              )}
            </div>
          )}
          {hasSearched && visitorData.length === 0 && !selectedVisitor && (
            <p className="rounded-lg border bg-white p-4 text-sm">
              No visitor profiles matched this organization search.
            </p>
          )}
        </>
      ) : (
        <>
          <header>
            <h2 className="text-xl font-semibold">Prescheduled visitor</h2>
            <p className="text-sm text-muted-foreground">
              Find an existing appointment by visit pass ID. The appointment
              must be approved and not already checked in or out.
            </p>
          </header>
          <div className="flex gap-2">
            <label className="sr-only" htmlFor="appointment-reference">
              Visit pass ID
            </label>
            <Input
              id="appointment-reference"
              value={appointmentRef}
              onChange={(e) => {
                setAppointmentRef(e.target.value);
                setAppointment(null);
                setIdentityConfirmed(false);
                setVerified(false);
                setOtpSent(false);
                setOtp(["", "", "", "", "", ""]);
                setCapturedFile(null);
                setCapturedImage(null);
                idempotencyKey.current = crypto.randomUUID();
              }}
              placeholder="Visit pass ID (e.g. VIS-…)"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void lookupPrescheduled();
                }
              }}
            />
            <Button
              type="button"
              onClick={() => void lookupPrescheduled()}
              disabled={lookupState.isLoading || !appointmentRef.trim()}
            >
              <Search className="mr-2 size-4" aria-hidden="true" />
              {lookupState.isLoading ? "Searching…" : "Find appointment"}
            </Button>
          </div>
          {lookupState.isError && (
            <p role="alert" className="text-sm text-red-800">
              Appointment not found or unavailable. Confirm the visit pass ID and
              organization.
            </p>
          )}
        </>
      )}

      {(identity || scheduledIdentity) && (
        <>
          {(identity?.is_blacklisted || scheduledIdentity?.is_blacklisted) && <div role="alert" className="rounded-lg border-2 border-red-700 bg-red-50 p-4 text-red-950">
            <p className="font-bold">Blacklisted visitor — do not allow entry</p>
            <p className="text-sm">{identity?.blacklist_reason || scheduledIdentity?.blacklist_reason}</p>
            <p className="mt-1 text-xs">Complete check-in and record the entry decision in the dashboard.</p>
          </div>}
          <section className="flex items-center gap-4 rounded-lg border bg-white p-4">
            {resolveImageUrl(photo) ? (
              <img
                className="size-16 rounded-full object-cover"
                src={resolveImageUrl(photo)!}
                alt="Saved visitor profile"
              />
            ) : (
              <span className="grid size-16 place-items-center rounded-full bg-muted">
                <UserRoundCheck aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">
                {identity?.first_name ?? scheduledIdentity?.visitor_first_name}{" "}
                {identity?.last_name ?? scheduledIdentity?.visitor_last_name}
              </h3>
              <p className="text-sm text-muted-foreground">
                Phone{" "}
                {identity?.phone_masked ??
                  scheduledIdentity?.visitor_phone_masked}
              </p>
              {mode === "returning" && identity && (
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-sm">
                  {currentVisitorEmail.trim() ? (
                    <>
                      <span className="text-muted-foreground">Email:</span>
                      <span className="font-medium text-maroon">{currentVisitorEmail.trim()}</span>
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                        Edited
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCurrentVisitorEmail("");
                          setTempEmail("");
                          setOtp(["", "", "", "", "", ""]);
                          setOtpSent(false);
                          setVerified(false);
                        }}
                        className="text-xs text-muted-foreground hover:text-red-600 underline cursor-pointer"
                      >
                        Reset to saved
                      </button>
                    </>
                  ) : identity.email ? (
                    <p className="text-sm text-muted-foreground">
                      Email{" "}
                      <span className="font-medium text-foreground">{identity.email}</span>
                    </p>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      Email: Using already existing saved email
                    </span>
                  )}
                </div>
              )}
              {mode === "prescheduled" && scheduledIdentity && (
                <p className="text-sm text-muted-foreground">
                  Email{" "}
                  <span className="font-medium text-foreground">
                    {scheduledIdentity.visitor_email || scheduledIdentity.email || "No email registered"}
                  </span>
                </p>
              )}
              {identity?.last_visit_at && (
                <p className="text-sm text-muted-foreground">
                  Last visit:{" "}
                  {new Date(identity.last_visit_at).toLocaleString()} ·{" "}
                  {identity.last_appointment_status.replaceAll("_", " ")}
                </p>
              )}
              {scheduledIdentity && (
                <p className="text-sm text-muted-foreground">
                  Appointment:{" "}
                  {new Date(scheduledIdentity.date_time).toLocaleString()} ·{" "}
                  {scheduledIdentity.status.replaceAll("_", " ")} · Pass{" "}
                  {scheduledIdentity.pass_id || "not assigned"}
                </p>
              )}
            </div>
            {identity && (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setTempEmail(currentVisitorEmail);
                    setEditEmailDialogOpen(true);
                  }}
                >
                  <Pencil className="mr-1.5 h-4 w-4" />
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setSelectedVisitor(null);
                    setCurrentVisitorEmail("");
                    setTempEmail("");
                    setVerified(false);
                    setOtpSent(false);
                    setOtp(["", "", "", "", "", ""]);
                  }}
                >
                  Choose another
                </Button>
              </div>
            )}
            {scheduledIdentity && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setAppointment(null)}
              >
                Clear
              </Button>
            )}
          </section>
          {!appointmentEligible && (
            <p
              role="alert"
              className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
            >
              This appointment cannot be checked in. It must be approved and not
              already checked in or checked out.
            </p>
          )}
          {appointmentEligible && (
            <label className="flex items-start gap-3 rounded-lg border bg-white p-4 text-sm">
              <input
                className="mt-1"
                type="checkbox"
                checked={identityConfirmed}
                onChange={(event) => setIdentityConfirmed(event.target.checked)}
              />
              <span>
                I confirm the visitor in front of me matches this saved
                profile/appointment. The email code will still be required.
              </span>
            </label>
          )}
          {identityConfirmed && (identity || scheduledIdentity) && (
            <div className={`grid gap-3 rounded-lg border bg-white p-4 ${mode === "returning" && !isBranchManager ? "sm:grid-cols-2" : "grid-cols-1"}`}>
              {mode === "returning" && !isBranchManager && (
                <label className="space-y-1 text-sm font-medium">
                  <span>Branch <span className="text-red-600">*</span></span>
                  <select className="h-10 w-full rounded-md border bg-transparent px-3 text-sm" value={currentBranch?.id ?? ""} onChange={(event) => { setBranchId(event.target.value); setGateId(""); idempotencyKey.current = crypto.randomUUID(); }}>
                    {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                  </select>
                </label>
              )}
              <label className="space-y-1 text-sm font-medium">Check-in gate (optional)
                <select className="h-10 w-full rounded-md border bg-transparent px-3 text-sm" value={gateId} onChange={(event) => { setGateId(event.target.value); idempotencyKey.current = crypto.randomUUID(); }}>
                  <option value="">Select gate</option>
                  {activeGates.map((gate) => <option key={gate.id} value={gate.id}>{gate.name}</option>)}
                </select>
              </label>
            </div>
          )}
          {appointmentEligible && identityConfirmed && (
            <OtpPanel
              otp={otp}
              setOtp={setOtp}
              onVerify={() => void verifyCode()}
              onResend={() => void sendCode()}
              verifying={
                verifyVisitorState.isLoading || verifyAppointmentState.isLoading
              }
              sending={
                sendVisitorState.isLoading || sendAppointmentState.isLoading
              }
              verified={verified}
              sent={otpSent}
              emailProvided={Boolean(currentVisitorEmail.trim() || identity?.email || scheduledIdentity?.visitor_email || scheduledIdentity?.email)}
              targetEmail={currentVisitorEmail.trim() || (mode === "returning" ? identity?.email : (scheduledIdentity?.visitor_email || scheduledIdentity?.email))}
              isEmailEdited={Boolean(
                mode === "returning" &&
                currentVisitorEmail.trim() &&
                (!identity?.email || currentVisitorEmail.trim().toLowerCase() !== identity.email.trim().toLowerCase())
              )}
              mode={mode}
              isEmailRequired={effectiveConfig?.require_email !== false}
            />
          )}
          {appointmentEligible && identityConfirmed && (
            <section className="space-y-3 rounded-xl border bg-white p-4">
              <h3 className="font-semibold">
                Current visitor photo {effectiveConfig?.require_visitor_photo !== false ? "(required)" : "(optional)"}
              </h3>
              {capturedImage && (
                <img
                  className="size-32 rounded-lg object-cover"
                  src={capturedImage}
                  alt="Current visitor check-in photo"
                />
              )}
              <Suspense
                fallback={<p role="status">Loading camera controls…</p>}
              >
                <FaceCapture
                  onSkip={effectiveConfig?.require_visitor_photo === false ? () => {
                    setCapturedFile(null);
                    setCapturedImage(null);
                    idempotencyKey.current = crypto.randomUUID();
                  } : undefined}
                  onComplete={(file, preview) => {
                    setCapturedFile(file);
                    setCapturedImage(preview);
                    idempotencyKey.current = crypto.randomUUID();
                  }}
                />
              </Suspense>
            </section>
          )}
          {mode === "returning" && identityConfirmed && (verified || effectiveConfig?.require_email === false) && (
            <CurrentVisitFields
              values={visitFields}
              onChange={(values) => {
                setVisitFields(values);
                idempotencyKey.current = crypto.randomUUID();
              }}
              hasIdDoc={hasIdDoc}
              setHasIdDoc={setHasIdDoc}
              idDocType={idDocType}
              setIdDocType={setIdDocType}
              idDocName={idDocName}
              setIdDocName={setIdDocName}
              idDocNumber={idDocNumber}
              setIdDocNumber={setIdDocNumber}
              docFile={docFile}
              docPreview={docPreview}
              docInputRef={docInputRef}
              onDocFileChange={handleDocFileChange}
              onRemoveDocFile={handleRemoveDocFile}
              savedDocUrl={selectedVisitor?.id_document_url}
              savedDocType={selectedVisitor?.id_document_type}
              savedDocNumber={selectedVisitor?.id_document_number}
              checkinConfig={effectiveConfig}
              onFieldChange={() => {
                idempotencyKey.current = crypto.randomUUID();
              }}
              branchName={currentBranch?.name}
              otherBranches={branches.filter((b) => b.id !== branchId).map((b) => b.name)}
            />
          )}
          {mode === "prescheduled" &&
            appointmentEligible &&
            identityConfirmed &&
            (verified || effectiveConfig?.require_email === false) && (
              <section className="space-y-3 rounded-xl border bg-white p-4">
                <DeclarationsSection
                  category={prescheduledCategory}
                  setCategory={setPrescheduledCategory}
                  isLaptop={isLaptop}
                  setIsLaptop={(val) => {
                    setIsLaptop(val);
                    if (val) setHasNoLaptop(false);
                  }}
                  hasNoLaptop={hasNoLaptop}
                  setHasNoLaptop={(val) => {
                    setHasNoLaptop(val);
                    if (val) setIsLaptop(false);
                  }}
                  make={make}
                  setMake={setMake}
                  model={model}
                  setModel={setModel}
                  serial={serial}
                  setSerial={setSerial}
                  isVehicle={isVehicle}
                  setIsVehicle={(val) => {
                    setIsVehicle(val);
                    if (val) setHasNoVehicle(false);
                  }}
                  hasNoVehicle={hasNoVehicle}
                  setHasNoVehicle={(val) => {
                    setHasNoVehicle(val);
                    if (val) setIsVehicle(false);
                  }}
                  vehicleNo={vehicleNo}
                  setVehicleNo={setVehicleNo}
                  hasIdDoc={hasIdDoc}
                  setHasIdDoc={setHasIdDoc}
                  idDocType={idDocType}
                  setIdDocType={setIdDocType}
                  idDocName={idDocName}
                  setIdDocName={setIdDocName}
                  idDocNumber={idDocNumber}
                  setIdDocNumber={setIdDocNumber}
                  docFile={docFile}
                  docPreview={docPreview}
                  docInputRef={docInputRef}
                  onDocFileChange={handleDocFileChange}
                  onRemoveDocFile={handleRemoveDocFile}
                  savedDocUrl={appointment?.id_document_url}
                  savedDocType={appointment?.id_document_type}
                  savedDocNumber={appointment?.id_document_number}
                  checkinConfig={effectiveConfig}
                  onFieldChange={() => {
                    idempotencyKey.current = crypto.randomUUID();
                  }}
                />
              </section>
            )}
          {effectiveConfig?.require_compliance_documents && Boolean(effectiveConfig.compliance_documents?.length) && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-3">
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
                {effectiveConfig.compliance_documents!.map((doc) => {
                  const file = complianceFiles[doc.id];
                  const preview = compliancePreviews[doc.id];
                  const savedDocs = selectedVisitor?.compliance_documents ?? appointment?.compliance_documents;
                  const existingDoc = savedDocs?.find((d) => (d.document_id === doc.id || d.id === doc.id));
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
          {effectiveConfig?.require_disclaimer && (
            <div className="rounded-xl border-2 border-amber-300 bg-amber-50/70 p-4 transition-all">
              <label htmlFor="receptionist-disclaimer-checkbox" className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  id="receptionist-disclaimer-checkbox"
                  checked={disclaimerAccepted}
                  onChange={(e) => setDisclaimerAccepted(e.target.checked)}
                  className="mt-1 size-4 rounded border-gray-300 text-maroon accent-maroon focus:ring-maroon cursor-pointer"
                />
                <div className="text-xs text-gray-800 leading-relaxed">
                  <span className="font-semibold text-gray-900 block mb-1">
                    Visitor Declaration & Safety Agreement <span className="text-rose-500">*</span>
                  </span>
                  {effectiveConfig.disclaimer_text ||
                    "I confirm that the details provided are accurate and agree to follow all visitor safety, security, and confidentiality policies while on the premises."}
                </div>
              </label>
            </div>
          )}
          <PlatformTermsConsent
            id="receptionist-platform-terms-checkbox"
            checked={platformTermsAccepted}
            onCheckedChange={setPlatformTermsAccepted}
            organizationName={user?.organization_name}
          />
          <Button
            type="button"
            onClick={() => void submit()}
            disabled={
              busy ||
              !identityConfirmed ||
              (effectiveConfig?.require_email !== false && !verified) ||
              (effectiveConfig?.require_visitor_photo !== false && !capturedFile) ||
              (mode === "prescheduled" && !appointment?.check_in_eligible) ||
              (effectiveConfig?.require_disclaimer && !disclaimerAccepted) ||
              !platformTermsAccepted
            }
          >
            {busy ? "Checking in…" : "Complete check-in"}
          </Button>
        </>
      )}

      <Dialog open={editEmailDialogOpen} onOpenChange={setEditEmailDialogOpen}>
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle>Edit Visitor Email</DialogTitle>
            <DialogDescription>
              Update the email address for {identity?.first_name} {identity?.last_name}.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = tempEmail.trim();
              if (trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
                notify.error("Enter a valid email address.");
                return;
              }
              setCurrentVisitorEmail(trimmed);
              setOtp(["", "", "", "", "", ""]);
              setOtpSent(false);
              setVerified(false);
              setEditEmailDialogOpen(false);
              if (trimmed) {
                notify.success(`Email updated to ${trimmed}`);
              } else {
                notify.info("Using saved visitor email.");
              }
            }}
            className="space-y-4"
          >
            <div className="space-y-2">
              <label
                htmlFor="returning-visitor-current-email"
                className="text-sm font-medium"
              >
                Current email, if it has changed
              </label>
              <Input
                id="returning-visitor-current-email"
                type="email"
                autoComplete="email"
                value={tempEmail}
                onChange={(e) => setTempEmail(e.target.value)}
                placeholder={identity?.email ? `Saved: ${identity.email}` : "Leave blank to use the saved email"}
                autoFocus
              />
              <p className="text-xs text-muted-foreground">
                {identity?.email ? (
                  <>Currently saved email: <strong className="text-foreground">{identity.email}</strong>. Entering a new email here sends the verification code to the new address and updates the saved profile upon check-in.</>
                ) : (
                  <>If not edited (left blank), the verification code goes to the already existing saved email. If edited, the code goes to this new email and replaces the saved email after check-in succeeds.</>
                )}
              </p>
            </div>
            <DialogFooter className="flex gap-2 sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setTempEmail(currentVisitorEmail);
                  setEditEmailDialogOpen(false);
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-maroon hover:bg-maroon-dark text-white"
              >
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
