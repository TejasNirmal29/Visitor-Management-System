import { Button } from "@/components/ui/button";
import { getPublicAssetUrl } from "@/lib/utils/helperFunctions";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import {
  useCheckSlugQuery,
  useEmpoyeeSendOtpMutation,
  useEmpoyeeVerifyOtpMutation,
  usePreScheduleVisitorMutation,
  useGetPublicCheckInBranchesQuery,
} from "@/lib/features/visitor-check-in/visitorApi";
import z from "zod";
import { useEffect, useState } from "react";

import { CalendarIcon, Clock3, Loader2, Plus } from "lucide-react";

import { format } from "date-fns";

import { Calendar } from "@/components/ui/calendar";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { FormLabel } from "@/components/form/FormFields";
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import VisitorCard from "./VisitorCard";
import { visitorFieldsSchema } from "@/schema/visitorSchema";
import OTPVerification from "@/components/OTPVerification";
import { notify as toast } from "@/lib/utils/toasts";

const singleVisitorSchema = visitorFieldsSchema.pick({
  first_name: true,
  last_name: true,
  phone: true,
  email: true,
  position: true,
  company: true,
});

const formSchema = z.object({
  visitors: z.array(singleVisitorSchema),
});

export type FormValues = z.infer<typeof formSchema>;

export default function PreSchedule() {
  const { slug } = useParams<{ slug: string }>();
  const trimmedSlug = slug?.trim() ?? "";
  const {
    data: slugCheck,
    isLoading: slugLoading,
    isError: slugError,
  } = useCheckSlugQuery(trimmedSlug, { skip: !trimmedSlug });
  const org = slugCheck?.organization ?? null;
  const employeeBasePath = trimmedSlug ? `/employee/${trimmedSlug}` : "/employee";
  const { data: branchesResponse, isLoading: branchesLoading, isError: branchesError } = useGetPublicCheckInBranchesQuery(
    { slug: trimmedSlug, feature: "pre_schedule_check_in" },
    { skip: !org },
  );
  const branches = branchesResponse?.data ?? [];

  const [date, setDate] = useState<Date>();
  const [time, setTime] = useState("");
  const [branchId, setBranchId] = useState("");
  const [gateId, setGateId] = useState("");
  const [empEmail, setEmpEmail] = useState("");
  const [otpEmail, setOtpEmail] = useState("");
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendTimer, setResendTimer] = useState(30);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const status = searchParams.get("status");
  const [sendOtp, { isLoading: sendOtpLoading }] = useEmpoyeeSendOtpMutation();
  const [verifyOtp, { isLoading: verifyOtpLoading }] =
    useEmpoyeeVerifyOtpMutation();

  const isHostEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(empEmail.trim());
  const selectedBranch = branches.find((branch) => branch.id === branchId);
  const gates = selectedBranch?.gates ?? [];
  const isLocationComplete = Boolean(selectedBranch) && (gates.length === 0 || gates.some((gate) => gate.id === gateId));

  useEffect(() => {
    if (branches.length && !branches.some((branch) => branch.id === branchId)) {
      setBranchId(branches.length === 1 ? branches[0].id : "");
      setGateId("");
    }
  }, [branchId, branches]);

  useEffect(() => {
    if (gates.length && !gates.some((gate) => gate.id === gateId)) setGateId("");
    else if (!gates.length && gateId) setGateId("");
  }, [gateId, gates]);

  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { isSubmitting, isValid },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    mode: "onChange",
    defaultValues: {
      visitors: [
        {
          first_name: "",
          last_name: "",
          phone: "",
          email: "",
          position: "",
          company: "",
        },
      ],
    },
  });

  const primaryVisitorEmail = String(watch("visitors.0.email") ?? "").trim().toLowerCase();
  const isVisitorEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(primaryVisitorEmail);
  const isScheduleDisabled =
    !date || !time || !isLocationComplete || !isHostEmailValid || !isValid || isSubmitting;

  useEffect(() => {
    if (otpEmail && primaryVisitorEmail !== otpEmail) {
      setOtpEmail("");
      setOtp(["", "", "", "", "", ""]);
      setOtpSent(false);
      setOtpVerified(false);
      setResendTimer(30);
    }
  }, [otpEmail, primaryVisitorEmail]);

  const { fields, append, remove } = useFieldArray({
    control,
    name: "visitors",
  });

  const [preScheduleVisitor] = usePreScheduleVisitorMutation();

  const onSubmit = async (data: FormValues) => {
    if (!date || !time) return;
    if (!otpVerified || otpEmail !== String(data.visitors[0]?.email ?? "").trim().toLowerCase()) {
      toast.error("Verify the primary visitor’s email before submitting the appointment request.");
      return;
    }
    if (!trimmedSlug) {
      console.error("Organization slug is required for pre-schedule");
      return;
    }

    const date_time = new Date(
      `${format(date, "yyyy-MM-dd")}T${time}`,
    ).toISOString();

    try {
      const result = await preScheduleVisitor({
        slug: trimmedSlug ?? null,
        date_time,
        branch_id: branchId,
        gate_id: gateId || null,
        employee_email: empEmail,
        visitors: data.visitors,
        login_user: "",
        visitor_otp_email: otpEmail,
        visitor_otp: otp.join(""),
      }).unwrap();

      if (result.data?.approval_notification_sent === false) {
        toast.error("Your request was saved, but we could not email the host. Please contact the organization to confirm it.");
      } else {
        toast.success("Appointment request sent to the host for approval.");
      }

      reset();

      setDate(undefined);
      setTime("");
      setGateId("");
      if (branches.length > 1) setBranchId("");
      setEmpEmail("");
      setOtpEmail("");

      setOtp(["", "", "", "", "", ""]);
      setOtpSent(false);
      setOtpVerified(false);

      setResendTimer(30);
    } catch (err) {
      console.error(err);
      toast.error("Could not submit the appointment request. Please review the form and try again.");
    }
  };

  const handleSendOtp = async () => {
    if (!isVisitorEmailValid) {
      toast.error("Enter a valid email for the primary visitor first.");
      return;
    }
    try {
      await sendOtp({
        employee_email: empEmail,
        visitor_email: primaryVisitorEmail,
        slug: trimmedSlug,
        branch_id: branchId,
      }).unwrap();

      setOtpEmail(primaryVisitorEmail);
      setOtpSent(true);
      setResendTimer(30);
      toast.success("A verification code was sent to the primary visitor’s email.");
    } catch (error) {
      console.error(error);
      toast.error("Could not send the visitor verification code. Check the host and branch, then try again.");
    }
  };

  const handleResendOtp = async () => {
    try {
      setResendLoading(true);

      await sendOtp({
        employee_email: empEmail,
        visitor_email: primaryVisitorEmail,
        slug: trimmedSlug,
        branch_id: branchId,
      }).unwrap();

      // reset otp boxes
      setOtp(["", "", "", "", "", ""]);
      setOtpEmail(primaryVisitorEmail);

      // restart timer
      setResendTimer(30);

      // focus first box
      const firstInput = document.getElementById("otp-0") as HTMLInputElement;

      firstInput?.focus();
    } catch (error) {
      console.error(error);
      toast.error("Could not resend the visitor verification code.");
    } finally {
      setResendLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    try {
      const enteredOtp = otp.join("");

      await verifyOtp({
        email: otpEmail,
        otp: enteredOtp,
        slug: trimmedSlug,
        employee_email: empEmail,
        branch_id: branchId,
      }).unwrap();
      setOtpVerified(true);
      toast.success("Visitor email verified. The appointment request will be sent to the host for approval.");
    } catch (error) {
      console.error(error);
      toast.error("The visitor verification code is invalid or expired.");
    }
  };

  useEffect(() => {
    let interval: NodeJS.Timeout;

    if (otpSent && resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    }

    return () => clearInterval(interval);
  }, [otpSent, resendTimer]);

  useEffect(() => {
    if (status) {
      const timer = setTimeout(() => {
        navigate(employeeBasePath, {
          replace: true,
        });
      }, 4000);

      return () => clearTimeout(timer);
    }
  }, [status, navigate, employeeBasePath]);

  const canSchedule = otpVerified && otpEmail === primaryVisitorEmail;

  if (!trimmedSlug) {
    return <Navigate to="/404" replace />;
  }

  if (slugLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="h-8 w-8 animate-spin text-maroon" />
      </div>
    );
  }

  if (slugError || !slugCheck?.exists || !org) {
    return <Navigate to="/404" replace />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Sticky Header */}
      <div className="sticky top-0 z-10 w-full border-b bg-white">
        <nav
          className="w-full px-4 lg:px-6 h-14 flex items-center justify-between bg-maroon shadow-lg"
          style={{
            background:
              "linear-gradient(90deg, rgb(112, 26, 64) 0%, rgb(84, 11, 40) 100%)",
          }}
        >
          <div className="flex items-center gap-3">
            <img
              src={getPublicAssetUrl("/app.png")}
              alt="Visit MI logo"
              width={40}
              height={40}
              loading="eager"
              decoding="async"
              className="text-center mx-auto mb-2 bg-white rounded-full"
            />
            {/* <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-amber-500 text-maroon border-2 border-orange-200 font-bold text-lg shadow-md">
                            I
                        </div> */}

            <Link to={employeeBasePath} className="flex flex-col leading-tight">
              <span className="font-bold text-white text-xl sm:text-lg">Visit MI</span>
              <span className="text-[11px] text-white/80 sm:text-[10px]">{org.name}</span>
            </Link>
          </div>
        </nav>
      </div>

      <div className="mx-auto max-w-xl p-4 overflow-visible">
        {status === "success" && (
          <div className="rounded-md bg-green-100 text-green-700 border border-green-200 p-3 text-sm">
            Google Calendar connected successfully. Future visitor schedules and
            reminders will now sync with your calendar.
          </div>
        )}

        {status === "failed" && (
          <div className="rounded-md bg-red-100 text-red-700 border border-red-200 p-3 text-sm">
            Failed to connect Google Calendar. Please try again.
          </div>
        )}
        <form onSubmit={handleSubmit(onSubmit)}>
          <div className="space-y-6">
            <div className="border-b p-4">
              <h2 className="text-lg font-semibold">Pre Schedule Visitors</h2>

              <p className="text-sm text-muted-foreground mt-1">
                Add one or multiple visitors
              </p>
            </div>

            {/* Schedule Section */}
            <div className="rounded-2xl border bg-white p-4 space-y-4">
              <div>
                <h2 className="text-lg font-semibold">Schedule Visit</h2>

                <p className="text-sm text-muted-foreground">
                  Select the visit date, time, branch, gate, and host.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Date */}
                <div className="space-y-2">
                  <FormLabel htmlFor="visit-date" label="Visit Date" required />

                  <Popover>
                    <PopoverTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        className="
              h-9 w-full justify-start rounded-md
              border-gray-200 bg-white text-left font-normal
            "
                      >
                        <CalendarIcon className="mr-2 h-4 w-4 text-[#8b1a30]" />

                        {date ? (
                          format(date, "PPP")
                        ) : (
                          <span className="text-gray-400">
                            Select visit date
                          </span>
                        )}
                      </Button>
                    </PopoverTrigger>

                    <PopoverContent
                      side="bottom"
                      align="start"
                      sideOffset={4}
                      avoidCollisions={false}
                      className="w-auto rounded-2xl p-0 bg-white shadow-xl border z-9999"
                    >
                      <Calendar
                        mode="single"
                        selected={date}
                        onSelect={setDate}
                        disabled={(date) => {
                          const today = new Date();
                          today.setHours(0, 0, 0, 0);

                          // 4 weeks from today
                          const maxDate = new Date(today);
                          maxDate.setDate(today.getDate() + 36);

                          return date < today || date > maxDate;
                        }}
                        captionLayout="dropdown"
                      />
                    </PopoverContent>
                  </Popover>
                </div>

                {/* Time */}
                {/* Time */}
                <div className="space-y-2">
                  <FormLabel htmlFor="visit-time" label="Visit Time" required />

                  <Select value={time || ""} onValueChange={setTime}>
                    <SelectTrigger className="h-11 w-full rounded-md">
                      <div className="flex items-center gap-2">
                        <Clock3 className="h-4 w-4 text-[#8b1a30]" />
                        <SelectValue placeholder="Select time" />
                      </div>
                    </SelectTrigger>

                    <SelectContent className="max-h-72">
                      {Array.from({ length: 48 }).map((_, index) => {
                        const hour = Math.floor(index / 2);
                        const minute = index % 2 === 0 ? "00" : "30";
                        const time24 = `${String(hour).padStart(2, "0")}:${minute}`;
                        const hour12 =
                          hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
                        const ampm = hour >= 12 ? "PM" : "AM";

                        return (
                          <SelectItem key={time24} value={time24}>
                            {`${String(hour12).padStart(2, "0")}:${minute} ${ampm}`}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:col-span-2 sm:grid-cols-2">
                  {branches.length > 0 ? <label className="space-y-2 text-sm font-medium">
                    <span>Branch <span className="text-red-600">*</span></span>
                    <SearchableSelect
                      value={branchId}
                      options={branches.map((branch) => ({
                        value: branch.id,
                        label: branch.name,
                        description: [branch.city, branch.state].filter(Boolean).join(", ") || undefined,
                      }))}
                      onValueChange={(value) => {
                        if (value !== branchId) {
                          setOtp(["", "", "", "", "", ""]);
                          setOtpSent(false);
                          setOtpVerified(false);
                          setResendTimer(30);
                        }
                        setBranchId(value);
                        setGateId("");
                      }}
                      placeholder={branchesLoading ? "Loading branches…" : "Choose a branch"}
                      searchPlaceholder="Search branches…"
                      emptyMessage="No active branches are available."
                      ariaLabel="Choose appointment branch"
                      disabled={branchesLoading || branches.length === 0}
                    />
                  </label> : null}
                  {gates.length > 0 && <label className="space-y-2 text-sm font-medium">
                    <span>Gate <span className="text-red-600">*</span></span>
                    <SearchableSelect
                      value={gateId}
                      options={gates.map((gate) => ({ value: gate.id, label: gate.name }))}
                      onValueChange={setGateId}
                      placeholder={!branchId ? "Choose a branch first" : gates.length ? "Choose a gate" : "No active gates"}
                      searchPlaceholder="Search gates…"
                      emptyMessage="No active gates are available for this branch."
                      ariaLabel="Choose appointment gate"
                      disabled={!branchId || gates.length === 0}
                    />
                  </label>}
                  {branchesError ? (
                    <p role="alert" className="text-xs text-red-700 sm:col-span-2">Could not load this organization’s branches. Refresh the page and try again.</p>
                  ) : !branchesLoading && branches.length === 0 ? (
                    <p role="alert" className="text-xs text-red-700 sm:col-span-2">No active branches are available for scheduling.</p>
                  ) : null}
                </div>

                {/* Host email */}
                <div className="space-y-2 sm:col-span-2">
                  <FormLabel
                    htmlFor="host_email"
                    label="Host email"
                    required={true}
                  />
                  <Input
                    name="host_email"
                    type="email"
                    placeholder="name@company.com"
                    value={empEmail}
                    onChange={(e) => {
                      const nextEmail = e.target.value;
                      if (nextEmail.trim().toLowerCase() !== empEmail.trim().toLowerCase()) {
                        setOtp(["", "", "", "", "", ""]);
                        setOtpSent(false);
                        setOtpVerified(false);
                        setResendTimer(30);
                      }
                      setEmpEmail(nextEmail);
                    }}
                    className="rounded-md text-sm text-[#1a1a2e] bg-[#fafafa] transition-all duration-200 border border-[#e8e8f0]"
                  />

                  <div className="min-h-5">
                    {empEmail.trim() && !isHostEmailValid && (
                      <p className="text-xs text-red-700">Enter a valid host email address.</p>
                    )}
                    {isHostEmailValid && (
                      <p className="text-xs text-muted-foreground">
                        The host must be an active organization member assigned to this branch. After you submit, they’ll receive an approval request by email.
                      </p>
                    )}
                  </div>
                </div>

              </div>
            </div>

            {date && time && isLocationComplete && empEmail && isHostEmailValid && (
              <div className="space-y-5">
                <p className="text-sm text-muted-foreground">The first visitor is the booking contact. We’ll send the verification code to that visitor’s email, then ask the selected host to approve the request.</p>
                {fields.map((field, index) => (
                  <VisitorCard
                    key={field.id}
                    field={field}
                    index={index}
                    control={control}
                    watch={watch}
                    remove={remove}
                    fieldsLength={fields.length}
                  />
                ))}

                {/* Add Visitor */}
                <Button
                  type="button"
                  variant="outline"
                  className="w-full border border-gray-300 hover:border-gray-400"
                  onClick={() =>
                    append({
                      first_name: "",
                      last_name: "",
                      phone: "",
                      email: "",
                      position: "",
                      company: "",
                    })
                  }
                >
                  <Plus className="h-4 w-4 mr-2" />
                  Add Another Visitor
                </Button>
              </div>
            )}

            {otpSent && !otpVerified && (
              <div
                className={`
                rounded-2xl
                border
                bg-white
                p-5
                space-y-5
            `}
              >
                <div>
                  <h3 className="font-semibold text-lg">Verify visitor email</h3>

                  <p className={`text-sm text-muted-foreground leading-5`}>
                    Enter the 6 digit code sent to {otpEmail || "the primary visitor email"}
                  </p>
                </div>

                <OTPVerification
                  otp={otp}
                  setOtp={setOtp}
                  handleVerifyOtp={handleVerifyOtp}
                  handleResendOtp={handleResendOtp}
                  verifyOtpLoading={verifyOtpLoading}
                  resendLoading={resendLoading}
                  resendTimer={resendTimer}
                />
              </div>
            )}
            {canSchedule && (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                Visitor email verified. Submitting will send this appointment request to the host for approval.
              </p>
            )}

            {/* {otpVerified && (
                            <>
                                {
                                    status === "success" && (
                                        <div className="rounded-md bg-green-100 text-green-700 p-3 text-sm">
                                            Google Calendar connected successfully, now all future appointments will be directly available on your calender with reminders.
                                        </div>
                                    )
                                }

                                {
                                    status === "failed" && (
                                        <div className="rounded-md bg-red-100 text-red-700 p-3 text-sm">
                                            Failed to connect Google Calendar, but you can still schedule appointment.
                                        </div>
                                    )
                                }

                                <div className="rounded-2xl border bg-white p-5 space-y-4">

                                    <div>
                                        <h3 className="font-semibold text-lg">
                                            Connect Google Calendar
                                        </h3>

                                        <p className="text-sm text-muted-foreground">
                                            Connect your Google Calendar to automatically receive
                                            meeting reminders and future visitor schedules.
                                        </p>
                                    </div>
                                </div>

                            </>


                        )} */}

            <div className="border-t p-4 flex justify-end">
              {/* Verify the primary visitor's email before sending the request to the host. */}
              {isHostEmailValid &&
                !otpSent && !otpVerified && (
                  <Button
                    type="button"
                    disabled={isScheduleDisabled}
                    onClick={handleSendOtp}
                    className="bg-maroon hover:bg-maroon-dark"
                  >
                    {sendOtpLoading ? "Sending code..." : "Verify visitor email"}
                  </Button>
                )}

              {/* OTP NOT VERIFIED */}
              {otpSent && !otpVerified && (
                <Button
                  type="button"
                  disabled
                  className="bg-maroon hover:bg-maroon-dark"
                >
                  Verify visitor email first
                </Button>
              )}

              {/* FINAL SUBMIT */}
              {canSchedule && (
                <Button
                  type="submit"
                  disabled={isSubmitting || isScheduleDisabled}
                  className="bg-maroon hover:bg-maroon-dark"
                >
                  {isSubmitting ? "Submitting..." : "Submit appointment request"}
                </Button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
