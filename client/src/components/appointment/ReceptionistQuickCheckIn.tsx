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
import { Car, Laptop, Pencil, Search, UserRoundCheck } from "lucide-react";
import { resolveImageUrl } from "@/lib/utils/urlConfig";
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
  mode,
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
  mode?: Mode;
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
          Visitor email verification
        </h3>
        <p className="text-sm text-muted-foreground">
          {targetEmail ? (
            <>
              Send a one-time code to the updated email (
              <span className="font-medium text-foreground">{targetEmail}</span>
              ). Because the email was edited, the verification code will be sent to this new address instead of the already existing saved email. The code is required to finish check-in.
            </>
          ) : mode === "returning" ? (
            <>
              Send a one-time code to the visitor’s saved email. If not edited, the verification code goes to the already existing saved email; if edited (using the <strong>Edit</strong> button above), the code goes to that updated email. The code is required to finish check-in.
            </>
          ) : (
            <>
              Send a one-time code to the visitor’s {emailProvided ? "current email address" : "saved email"}. The code is required to finish check-in.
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
          {targetEmail ? (
            <>
              A code was sent to the updated email address (
              <span className="font-medium text-foreground">{targetEmail}</span>
              ).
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
  other_person_name: string;
  other_person_phone: string;
  other_person_email: string;
  is_laptop: boolean;
  make: string;
  model: string;
  serial_no: string;
  is_vehicle: boolean;
  vehicle_no: string;
};

function CurrentVisitFields({
  values,
  onChange,
}: {
  values: CurrentVisitValues;
  onChange: (values: CurrentVisitValues) => void;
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
                  {employee.email}
                </span>
              </button>
            ))}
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
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              Host name <span className="text-red-600">*</span>
              <Input
                value={values.other_person_name}
                onChange={(e) => update("other_person_name", e.target.value)}
                className="bg-slate-50 border border-slate-150 rounded-md"
                required
              />
            </label>
            <label className="space-y-1 text-sm">
              Host phone <span className="text-red-600">*</span>
              <Input
                type="tel"
                value={values.other_person_phone}
                onChange={(e) => update("other_person_phone", e.target.value)}
                className="bg-slate-50 border border-slate-150 rounded-md"
                required
              />
            </label>
            <label className="space-y-1 text-sm sm:col-span-2">
              Host email (optional)
              <Input
                type="email"
                value={values.other_person_email}
                onChange={(e) => update("other_person_email", e.target.value)}
                className="bg-slate-50 border border-slate-150 rounded-md"
              />
            </label>
          </div>
        )}
        {!values.employee_id && (
          <p className="text-xs text-amber-800">
            Choose a host before check-in.
          </p>
        )}
      </div>
      <label className="block space-y-1 text-sm font-medium">
        Purpose of visit <span className="text-red-600">*</span>
        <Input
          value={values.purpose}
          onChange={(e) => update("purpose", e.target.value)}
          className="bg-slate-50 border border-slate-150 rounded-md"
          maxLength={500}
          required
        />
      </label>
      <label className="block space-y-1 text-sm font-medium">
        Company{" "}
        {values.company.trim() ? (
          <span className="font-normal text-muted-foreground">
            (saved visitor profile)
          </span>
        ) : (
          <span className="text-red-700">(required)</span>
        )}
        <Input
          value={values.company}
          onChange={(e) => update("company", e.target.value)}
          required
          maxLength={120}
          className="bg-slate-50 border border-slate-150 rounded-md"
        />
      </label>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-medium">
          Current visit declarations
        </legend>
        <label className="flex items-center gap-2 rounded-md border p-3 text-sm">
          <input
            type="checkbox"
            checked={values.is_laptop}
            onChange={(e) => update("is_laptop", e.target.checked)}
            className="bg-slate-50 border border-slate-150 rounded-md"
          />
          <Laptop className="size-4" aria-hidden="true" /> Laptop
        </label>
        <label className="flex items-center gap-2 rounded-md border p-3 text-sm">
          <input
            type="checkbox"
            checked={values.is_vehicle}
            onChange={(e) => update("is_vehicle", e.target.checked)}
            className="bg-slate-50 border border-slate-150 rounded-md"
          />
          <Car className="size-4" aria-hidden="true" /> Vehicle
        </label>
      </fieldset>
      {values.is_laptop && (
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-sm">
            Make
            <Input
              value={values.make}
              onChange={(e) => update("make", e.target.value)}
              className="bg-slate-50 border border-slate-150 rounded-md"
            />
          </label>
          <label className="space-y-1 text-sm">
            Model
            <Input
              value={values.model}
              onChange={(e) => update("model", e.target.value)}
              className="bg-slate-50 border border-slate-150 rounded-md"
            />
          </label>
          <label className="space-y-1 text-sm">
            Serial number
            <Input
              value={values.serial_no}
              onChange={(e) => update("serial_no", e.target.value)}
              className="bg-slate-50 border border-slate-150 rounded-md"
            />
          </label>
        </div>
      )}
      {values.is_vehicle && (
        <label className="block space-y-1 text-sm">
          Vehicle registration
          <Input
            value={values.vehicle_no}
            onChange={(e) => update("vehicle_no", e.target.value)}
            className="bg-slate-50 border border-slate-150 rounded-md"
            required
          />
        </label>
      )}
    </div>
  );
}

export default function ReceptionistQuickCheckIn({ mode }: { mode: Mode }) {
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
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [serial, setSerial] = useState("");
  const [isVehicle, setIsVehicle] = useState(false);
  const [vehicleNo, setVehicleNo] = useState("");
  const [visitFields, setVisitFields] = useState<CurrentVisitValues>({
    employee_id: "",
    purpose: "",
    company: "",
    other_person_name: "",
    other_person_phone: "",
    other_person_email: "",
    is_laptop: false,
    make: "",
    model: "",
    serial_no: "",
    is_vehicle: false,
    vehicle_no: "",
  });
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
    setVisitFields((values) => ({
      ...values,
      company: visitor.company ?? "",
      employee_id: "",
      purpose: "",
      is_laptop: false,
      is_vehicle: false,
      make: "",
      model: "",
      serial_no: "",
      vehicle_no: "",
    }));
    setCapturedFile(null);
    setCapturedImage(null);
  };
  const lookupPrescheduled = async () => {
    try {
      const result = await lookupAppointment({
        reference: appointmentRef.trim(),
      }).unwrap();
      idempotencyKey.current = crypto.randomUUID();
      setAppointment(result.data);
      if (result.data.branch_id) setBranchId(result.data.branch_id);
      setGateId("");
      setIdentityConfirmed(false);
      setVerified(false);
      setOtpSent(false);
      setOtp(["", "", "", "", "", ""]);
      setCapturedFile(null);
      setCapturedImage(null);
      setIsLaptop(false);
      setMake("");
      setModel("");
      setSerial("");
      setIsVehicle(false);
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
      notify.success(currentVisitorEmail.trim()
        ? `Verification code sent to ${currentVisitorEmail.trim()}. It will replace the saved email after check-in.`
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
    if (!identityConfirmed || !verified || !capturedFile) {
      notify.error(
        "Confirm the visitor, verify their email, and capture a current photo before check-in.",
      );
      return;
    }
    if (mode === "returning" && !branchId) {
      notify.error("Select an active branch before checking in.");
      return;
    }
    if (
      mode === "returning" &&
      (!visitFields.employee_id ||
        (visitFields.employee_id === "other" &&
          !(
            visitFields.other_person_name.trim() &&
            visitFields.other_person_phone.trim()
          )) ||
        !visitFields.company.trim() ||
        !visitFields.purpose.trim())
    ) {
      notify.error("Choose a host and enter required host details.");
      return;
    }
    lock.current = true;
    const formData = new FormData();
    if (mode !== "returning") formData.append("visitor_otp", otp.join(""));
    formData.append("visitor_photo", capturedFile);
    if (mode === "returning" && branchId) formData.append("branch_id", branchId);
    if (gateId) formData.append("gate_id", gateId);
    if (mode === "returning") {
      const visit = getCurrentVisitValues();
      Object.entries(visit).forEach(([key, value]) =>
        formData.append(key, String(value)),
      );
      if (currentVisitorEmail.trim()) {
        formData.append("visitor_email", currentVisitorEmail.trim());
      }
    } else {
      Object.entries({
        is_laptop: isLaptop,
        make,
        model,
        serial_no: serial,
        is_vehicle: isVehicle,
        vehicle_no: vehicleNo,
      }).forEach(([key, value]) => formData.append(key, String(value)));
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
                      <span className="block break-words text-sm text-muted-foreground">
                        Phone {visitor.phone_masked} · {visitor.last_appointment_status.replaceAll("_", " ")}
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
              {mode === "returning" && identity && (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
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
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      Email: Using already existing saved email
                    </span>
                  )}
                </div>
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
              {mode === "returning" && !isBranchManager && <label className="space-y-1 text-sm font-medium">Branch
                <select className="h-10 w-full rounded-md border bg-transparent px-3 text-sm" value={currentBranch?.id ?? ""} onChange={(event) => { setBranchId(event.target.value); setGateId(""); idempotencyKey.current = crypto.randomUUID(); }}>
                  {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                </select>
              </label>}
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
              emailProvided={Boolean(currentVisitorEmail.trim())}
              targetEmail={currentVisitorEmail.trim()}
              mode={mode}
            />
          )}
          {appointmentEligible && identityConfirmed && (
            <section className="space-y-3 rounded-xl border bg-white p-4">
              <h3 className="font-semibold">
                Current visitor photo (required)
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
                  onComplete={(file, preview) => {
                    setCapturedFile(file);
                    setCapturedImage(preview);
                    idempotencyKey.current = crypto.randomUUID();
                  }}
                />
              </Suspense>
            </section>
          )}
          {mode === "returning" && identityConfirmed && verified && (
            <CurrentVisitFields
              values={visitFields}
              onChange={(values) => {
                setVisitFields(values);
                idempotencyKey.current = crypto.randomUUID();
              }}
            />
          )}
          {mode === "prescheduled" &&
            appointmentEligible &&
            identityConfirmed &&
            verified && (
              <section className="space-y-3 rounded-xl border bg-white p-4">
                <h3 className="font-semibold">Current visit declarations</h3>
                <label className="flex gap-2">
                  <input
                    type="checkbox"
                    checked={isLaptop}
                    onChange={(e) => {
                      setIsLaptop(e.target.checked);
                      idempotencyKey.current = crypto.randomUUID();
                    }}
                  />
                  <Laptop aria-hidden="true" /> Laptop
                </label>
                {isLaptop && (
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Input
                      aria-label="Laptop make"
                      placeholder="Make"
                      value={make}
                      onChange={(e) => {
                        setMake(e.target.value);
                        idempotencyKey.current = crypto.randomUUID();
                      }}
                    />
                    <Input
                      aria-label="Laptop model"
                      placeholder="Model"
                      value={model}
                      onChange={(e) => {
                        setModel(e.target.value);
                        idempotencyKey.current = crypto.randomUUID();
                      }}
                    />
                    <Input
                      aria-label="Laptop serial number"
                      placeholder="Serial number"
                      value={serial}
                      onChange={(e) => {
                        setSerial(e.target.value);
                        idempotencyKey.current = crypto.randomUUID();
                      }}
                    />
                  </div>
                )}
                <label className="flex gap-2">
                  <input
                    type="checkbox"
                    checked={isVehicle}
                    onChange={(e) => {
                      setIsVehicle(e.target.checked);
                      idempotencyKey.current = crypto.randomUUID();
                    }}
                  />
                  <Car aria-hidden="true" /> Vehicle
                </label>
                {isVehicle && (
                  <Input
                    aria-label="Vehicle registration number"
                    placeholder="Vehicle registration"
                    value={vehicleNo}
                    onChange={(e) => {
                      setVehicleNo(e.target.value);
                      idempotencyKey.current = crypto.randomUUID();
                    }}
                  />
                )}
              </section>
            )}
          <Button
            type="button"
            onClick={() => void submit()}
            disabled={
              busy ||
              !identityConfirmed ||
              !verified ||
              !capturedFile ||
              (mode === "prescheduled" && !appointment?.check_in_eligible)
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
                placeholder="Leave blank to use the saved email"
                autoFocus
              />
              <p className="text-xs text-muted-foreground">
                If not edited (left blank), the verification code goes to the already existing saved email. If edited, the code goes to this new email and replaces the saved email after check-in succeeds.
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
