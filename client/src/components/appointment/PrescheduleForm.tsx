import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
    usePortalPreScheduleVisitorMutation,
    useSendPortalPreScheduleOtpMutation,
    useVerifyPortalPreScheduleOtpMutation,
} from "@/lib/features/visitor-check-in/visitorApi";
import z from "zod";
import { useEffect, useMemo, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import {
    CalendarIcon,
    Clock3,
    Plus,
} from "lucide-react";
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
import { visitorFieldsSchema } from "@/schema/visitorSchema";
import { indianPhoneSchema, personNameSchema } from "@/schema/staffFields";
import EmployeeSearchSelect from "@/components/EmployeeSearchSelect";
import { useSearchEmployeesQuery, type SearchEmployee } from "@/lib/features/employee/employeeApi";
import { useSelector } from "react-redux";
import { selectUser } from "@/lib/features/auth/authSlice";
import VisitorCard from "@/pages/employee/VisitorCard";
import { notify as toast } from "@/lib/utils/toasts";
import OTPVerification from "@/components/OTPVerification";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useGetOrganizationBranchesQuery } from "@/lib/features/branch/branchApi";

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

const otherHostNameSchema = personNameSchema("Person to meet");
const isAppointmentTimeInPast = (date: Date) => Number.isNaN(date.getTime()) || date.getTime() <= Date.now();

export type FormValues = z.infer<typeof formSchema>;

// type PreScheduleFormProps = {
//     org_slug: string | null;
// };

export default function PreScheduleForm() {
// export default function PreScheduleForm({ slug }: PreScheduleFormProps) {
    const user = useSelector(selectUser)
    const isBranchManager = user?.role === "user" && user.branch_access_role === "branch_admin" && Boolean(user.branch_id);
    const { data: branchResponse, isLoading: branchesLoading } = useGetOrganizationBranchesQuery();
    const branches = useMemo(
        () => (branchResponse?.data?.branches ?? []).filter((branch) => branch.is_active && (!isBranchManager || branch.id === user?.branch_id)),
        [branchResponse?.data?.branches, isBranchManager, user?.branch_id],
    );
    const [branchId, setBranchId] = useState(user?.branch_id ?? "");
    const [gateId, setGateId] = useState("");
    const selectedBranchId = isBranchManager && user?.branch_id
        ? user.branch_id
        : branches.some((branch) => branch.id === branchId)
            ? branchId
            : branches.length === 1
                ? branches[0].id
                : "";
    const selectedBranch = branches.find((branch) => branch.id === selectedBranchId);
    const activeGates = useMemo(() => (selectedBranch?.gates ?? []).filter((gate) => gate.is_active), [selectedBranch]);
    const currentMembership = selectedBranch?.members.find((member) => member.user_id === user?.id);
    const usualGateId = currentMembership?.gate_ids.length === 1 && activeGates.some((gate) => gate.id === currentMembership.gate_ids[0])
        ? currentMembership.gate_ids[0]
        : "";
    const selectedGateId = activeGates.some((gate) => gate.id === gateId) ? gateId : usualGateId;

    // Schedule fields (Step 1)
    const [date, setDate] = useState<Date>();
    const [time, setTime] = useState("");
    const [selectedEmployee, setSelectedEmployee] = useState<SearchEmployee | null>(null);
    const [isOtherHost, setIsOtherHost] = useState(false);
    const [otherHost, setOtherHost] = useState({ name: "", phone: "", email: "" });
    const [otherHostErrors, setOtherHostErrors] = useState<{ name?: string; phone?: string; email?: string }>({});
    const [otherHostTouched, setOtherHostTouched] = useState<{ name: boolean; phone: boolean; email: boolean }>({ name: false, phone: false, email: false });
    const [otp, setOtp] = useState(["", "", "", "", "", ""]);
    const [otpSent, setOtpSent] = useState(false);
    const [otpVerified, setOtpVerified] = useState(false);
    const [resendLoading, setResendLoading] = useState(false);
    const [resendTimer, setResendTimer] = useState(30);

    // Employee search
    const [employeeSearch, setEmployeeSearch] = useState("");
    const [debounced, setDebounced] = useState("");

    // Get URL params for Google OAuth redirect
    // const queryParams = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
    // const status = queryParams.get("status");

    const [preScheduleVisitor, { isLoading: isSubmitting }] = usePortalPreScheduleVisitorMutation();
    const [sendOtp, { isLoading: sendOtpLoading }] = useSendPortalPreScheduleOtpMutation();
    const [verifyOtp, { isLoading: verifyOtpLoading }] = useVerifyPortalPreScheduleOtpMutation();

    const {
        control,
        handleSubmit,
        reset,
        watch,
        formState: { isSubmitting: isFormSubmitting, isValid }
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

    const { fields, append, remove } = useFieldArray({
        control,
        name: "visitors",
    });

    // Employee search
    useEffect(() => {
        if (selectedEmployee) return;
        const timer = setTimeout(() => {
            setDebounced(employeeSearch);
        }, 300);
        return () => clearTimeout(timer);
    }, [employeeSearch, selectedEmployee]);


    const { data: employeeData, isLoading: empSearchLoading } = useSearchEmployeesQuery({
        search: debounced, slug: user?.slug ?? null
    }, {
        skip: !debounced.trim(),
    });

    const employees = employeeData?.data || [];
    const otpEmail = isOtherHost
        ? user?.email?.trim() ?? ""
        : selectedEmployee?.email?.trim() ?? "";

    const resetOtpState = () => {
        setOtp(["", "", "", "", "", ""]);
        setOtpSent(false);
        setOtpVerified(false);
        setResendTimer(30);
    };

    const handleEmployeeSelection: Dispatch<SetStateAction<SearchEmployee | null>> = (nextEmployee) => {
        const employee = typeof nextEmployee === "function"
            ? nextEmployee(selectedEmployee)
            : nextEmployee;
        if (employee?.email !== selectedEmployee?.email) resetOtpState();
        setSelectedEmployee(employee);
    };

    const handleOtherHostSelection = (selected: boolean) => {
        if (selected !== isOtherHost) resetOtpState();
        setIsOtherHost(selected);
        if (!selected) {
            setOtherHostErrors({});
            setOtherHostTouched({ name: false, phone: false, email: false });
        }
    };

    const validateOtherHostField = (field: "name" | "phone" | "email", value: string) => {
        const result = field === "name"
            ? otherHostNameSchema.safeParse(value)
            : field === "phone"
                ? indianPhoneSchema.safeParse(value)
                : (!value.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()))
                    ? { success: true as const, data: value.trim() }
                    : { success: false as const, error: { issues: [{ message: "Enter a valid email address." }] } };
        setOtherHostErrors((previous) => ({
            ...previous,
            [field]: result.success ? undefined : result.error.issues[0]?.message,
        }));
        if (result.success && field !== "email") {
            setOtherHost((previous) => ({ ...previous, [field]: result.data }));
        }
        return result.success;
    };

    const handleOtherHostBlur = (field: "name" | "phone" | "email") => {
        setOtherHostTouched((previous) => ({ ...previous, [field]: true }));
        validateOtherHostField(field, otherHost[field]);
    };

    const updateOtherHostField = (field: "name" | "phone" | "email", value: string) => {
        if (field === "email" && value.trim() !== otherHost.email.trim()) resetOtpState();
        setOtherHost((previous) => ({ ...previous, [field]: value }));
        if (otherHostTouched[field]) validateOtherHostField(field, value);
    };

    useEffect(() => {
        if (!otpSent || resendTimer <= 0) return;
        const timer = setTimeout(() => setResendTimer((remaining) => remaining - 1), 1000);
        return () => clearTimeout(timer);
    }, [otpSent, resendTimer]);

    const handleSendOtp = async () => {
        if (!otpEmail) return;
        try {
            await sendOtp({
                slug: user?.slug ?? "",
                ...(isOtherHost ? {} : { employee_email: otpEmail }),
            }).unwrap();
            setOtpSent(true);
            setOtpVerified(false);
            setResendTimer(30);
        } catch (error) {
            console.error(error);
            toast.error("Could not send the verification code.");
        }
    };

    const handleResendOtp = async () => {
        if (!otpEmail) return;
        try {
            setResendLoading(true);
            await sendOtp({
                slug: user?.slug ?? "",
                ...(isOtherHost ? {} : { employee_email: otpEmail }),
            }).unwrap();
            setOtp(["", "", "", "", "", ""]);
            setResendTimer(30);
        } catch (error) {
            console.error(error);
            toast.error("Could not resend the verification code.");
        } finally {
            setResendLoading(false);
        }
    };

    const handleVerifyOtp = async () => {
        try {
            await verifyOtp({
                slug: user?.slug ?? "",
                otp: otp.join(""),
                ...(isOtherHost ? {} : { employee_email: otpEmail }),
            }).unwrap();
            setOtpVerified(true);
        } catch (error) {
            console.error(error);
            toast.error("The verification code is invalid or expired.");
        }
    };

    // Form submission
    const onSubmit = async (data: FormValues) => {
        if (!selectedBranchId || !branches.some((branch) => branch.id === selectedBranchId)) {
            toast.error("Choose an active branch.");
            return;
        }
        if (activeGates.length > 0 && !activeGates.some((gate) => gate.id === selectedGateId)) {
            toast.error("Choose an active gate for this branch.");
            return;
        }
        if (!date || !time) {
            toast.error("Choose an appointment date and time.");
            return;
        }
        if (!isOtherHost && !selectedEmployee?.email) {
            toast.error("Select the employee the visitors are meeting.");
            return;
        }
        const appointmentDate = new Date(`${format(date, "yyyy-MM-dd")}T${time}`);
        if (isAppointmentTimeInPast(appointmentDate)) {
            toast.error("Choose a future appointment date and time.");
            return;
        }
        if (isOtherHost) {
            setOtherHostTouched({ name: true, phone: true, email: true });
            const isNameValid = validateOtherHostField("name", otherHost.name);
            const isPhoneValid = validateOtherHostField("phone", otherHost.phone);
            const isEmailValid = validateOtherHostField("email", otherHost.email);
            if (!isNameValid || !isPhoneValid || !isEmailValid) return;
        }
        if (!otpVerified) {
            toast.error("Verify the selected host email before scheduling.");
            return;
        }
        // if (!slug) {
        //     console.error("Organization slug is required for pre-schedule");
        //     return;
        // }

        const date_time = appointmentDate.toISOString();

        try {
            const result = await preScheduleVisitor({
                slug: user?.slug ?? null,
                date_time,
                branch_id: selectedBranchId,
                gate_id: selectedGateId || null,
                employee_email: isOtherHost ? "" : selectedEmployee?.email ?? "",
                visitors: data.visitors,
                ...(isOtherHost ? {
                    other_host: {
                        name: otherHost.name.trim().replace(/\s+/g, " "),
                        phone: indianPhoneSchema.parse(otherHost.phone),
                        email: otherHost.email.trim() || null,
                    },
                } : {}),
                otp_email: otpEmail,
                otp: otp.join(""),
            }).unwrap();

            const delivery = result.data?.invitation_delivery;
            if (delivery?.failed) {
                toast.error(
                    `${delivery.failed} of ${delivery.total} meeting invitations could not be sent. The appointment was saved; please check email settings and resend the invitations.`,
                );
            } else if (result.data?.host_invitation === "missing_email") {
                toast.success("Appointment scheduled. Visitor invitations were sent; the host was not emailed because no host email was provided.");
            } else {
                toast.success("Appointment scheduled and invitations sent.");
            }

            // Reset everything
            setDate(undefined);
            setTime("");
            setSelectedEmployee(null);
            setIsOtherHost(false);
            setOtherHost({ name: "", phone: "", email: "" });
            setOtp(["", "", "", "", "", ""]);
            setOtpSent(false);
            setOtpVerified(false);
            reset();
        } catch (err) {
            console.log(err);
            toast.error("Could not schedule the appointment. Please try again.");
        }
    };

    const isLocationComplete = !!selectedBranchId && branches.some((branch) => branch.id === selectedBranchId) && (activeGates.length === 0 || activeGates.some((gate) => gate.id === selectedGateId));
    const isDateTimeComplete = !!date && !!time;
    const isStep1Complete = isDateTimeComplete && isLocationComplete;

    const isEmployeeSelected = isOtherHost || !!selectedEmployee;

    const isStep2Complete = isEmployeeSelected;

    const isStep3Complete = isValid;
    const isOtherHostValid = !isOtherHost || (
        otherHostNameSchema.safeParse(otherHost.name).success &&
        indianPhoneSchema.safeParse(otherHost.phone).success &&
        (!otherHost.email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(otherHost.email.trim()))
    );

    const canScheduleBase =
        isStep1Complete &&
        isEmployeeSelected &&
        isStep2Complete &&
        isOtherHostValid &&
        isStep3Complete;
    return (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 max-w-xl">
            {/* STEP 1: Schedule Details */}

            <div className="rounded-2xl border bg-white p-4 space-y-4">
                <div>
                    {/* <h2 className="text-lg font-semibold">Step 1: Schedule Visit</h2> */}
                    <p className="text-sm text-muted-foreground">
                        Select the visit date, time, branch, and gate.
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
                                    className="h-9 w-full justify-start rounded-md border-gray-200 bg-white text-left font-normal"
                                >
                                    <CalendarIcon className="mr-2 h-4 w-4 text-[#8b1a30]" />
                                    {date ? format(date, "PPP") : <span className="text-gray-400">Select visit date</span>}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent side="bottom" align="start" sideOffset={4} avoidCollisions={false} className="w-auto rounded-2xl p-0 bg-white shadow-xl border">
                                <Calendar
                                    mode="single"
                                    selected={date}
                                    onSelect={setDate}
                                    disabled={(date) => {
                                        const today = new Date();
                                        today.setHours(0, 0, 0, 0);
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
                    <div className="space-y-2">
                        <FormLabel htmlFor="visit-time" label="Visit Time" required />
                        <Select value={time} onValueChange={setTime}>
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
                                    const hour12 = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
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
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="space-y-2 text-sm font-medium">
                        <span>Branch <span className="text-red-600">*</span></span>
                        <SearchableSelect
                            value={selectedBranchId}
                            options={branches.map((branch) => ({ value: branch.id, label: branch.name }))}
                            onValueChange={(value) => { setBranchId(value); setGateId(""); }}
                            placeholder={branchesLoading ? "Loading branches…" : "Choose a branch"}
                            searchPlaceholder="Search branches"
                            emptyMessage="No active branches found."
                            ariaLabel="Appointment branch"
                            disabled={branchesLoading || isBranchManager}
                        />
                    </label>
                    <label className="space-y-2 text-sm font-medium">
                        <span>Gate {activeGates.length > 0 && <span className="text-red-600">*</span>}</span>
                        <SearchableSelect
                            value={selectedGateId}
                            options={activeGates.map((gate) => ({ value: gate.id, label: gate.name }))}
                            onValueChange={setGateId}
                            placeholder={!selectedBranchId ? "Choose a branch first" : activeGates.length ? "Choose a gate" : "No active gates"}
                            searchPlaceholder="Search gates"
                            emptyMessage="No active gates found for this branch."
                            ariaLabel="Appointment gate"
                            disabled={!selectedBranchId || activeGates.length === 0}
                        />
                    </label>
                </div>
            </div>


            {/* STEP 1.5: Select Employee (shown after date & time) */}
            {isStep1Complete && (
                <div className="rounded-2xl border bg-white p-4 space-y-4">
                    <div>
                        <h2 className="text-lg font-semibold">Select Who to Meet</h2>
                        <p className="text-sm text-muted-foreground">
                            Search for an employee or choose Other to enter host details.
                        </p>
                    </div>

                    <EmployeeSearchSelect
                        employees={employees}
                        isLoading={empSearchLoading}
                        setValue={() => { }}
                        employeeSearch={employeeSearch}
                        setEmployeeSearch={setEmployeeSearch}
                        selectedEmployee={selectedEmployee}
                        setSelectedEmployee={handleEmployeeSelection}
                        debounced={debounced}
                        setDebounced={setDebounced}
                        onSelectOther={handleOtherHostSelection}
                    />
                    {isOtherHost && (
                        <div className="grid grid-cols-1 gap-4 rounded-xl border bg-white p-4 sm:grid-cols-2">
                            <label className="space-y-2 text-sm font-medium">
                                <span>Person to meet</span>
                                <Input value={otherHost.name} onChange={(event) => updateOtherHostField("name", event.target.value)} onBlur={() => handleOtherHostBlur("name")} aria-invalid={Boolean(otherHostErrors.name)} aria-describedby={otherHostErrors.name ? "other-host-name-error" : undefined} placeholder="Enter the person's name" required />
                                {otherHostTouched.name && otherHostErrors.name && <span id="other-host-name-error" className="text-xs text-red-600" role="alert">{otherHostErrors.name}</span>}
                            </label>
                            <label className="space-y-2 text-sm font-medium">
                                <span>Phone</span>
                                <Input type="tel" inputMode="tel" value={otherHost.phone} onChange={(event) => updateOtherHostField("phone", event.target.value)} onBlur={() => handleOtherHostBlur("phone")} aria-invalid={Boolean(otherHostErrors.phone)} aria-describedby={otherHostErrors.phone ? "other-host-phone-error" : undefined} placeholder="Enter their phone number" required />
                                {otherHostTouched.phone && otherHostErrors.phone && <span id="other-host-phone-error" className="text-xs text-red-600" role="alert">{otherHostErrors.phone}</span>}
                            </label>
                            <label className="space-y-2 text-sm font-medium">
                                <span>Email</span>
                                <Input type="email" value={otherHost.email} onChange={(event) => updateOtherHostField("email", event.target.value)} onBlur={() => handleOtherHostBlur("email")} aria-invalid={Boolean(otherHostErrors.email)} aria-describedby={otherHostErrors.email ? "other-host-email-error" : undefined} placeholder="Enter their email address" />
                                {otherHostTouched.email && otherHostErrors.email && <span id="other-host-email-error" className="text-xs text-red-600" role="alert">{otherHostErrors.email}</span>}
                            </label>
                        </div>
                    )}
                </div>
            )}

            {/* Add visitor details after choosing a host */}
            {isStep2Complete && (
                <div className="space-y-5">
                    {/* <div className="rounded-2xl border bg-white p-4">
                        <h3 className="font-semibold text-lg">Step 3: Add Visitors</h3>
                        <p className="text-sm text-muted-foreground mt-1">
                            Add one or multiple visitors for this appointment
                        </p>
                    </div> */}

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

            {canScheduleBase && otpSent && !otpVerified && (
                <div className="rounded-2xl border bg-white p-5 space-y-4">
                    <p className="text-sm text-muted-foreground">Enter the verification code sent to {otpEmail}.</p>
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

            {/* Footer */}
            <div className="border-t p-4 flex justify-end">
                {!canScheduleBase ? (
                    <Button type="button" disabled className="bg-maroon hover:bg-maroon-dark">
                        {!isDateTimeComplete
                            ? "Choose a date and time first"
                            : !isLocationComplete
                                ? "Choose a branch and gate first"
                            : !isOtherHostValid
                                ? "Enter Other Host Details"
                            : !isStep3Complete
                                ? "Add Visitor Details First"
                                : !otpVerified
                                    ? "Verify Host Email First"
                                    : "Complete Form"}
                    </Button>
                ) : !otpVerified ? (
                    <Button type="button" onClick={otpSent ? undefined : handleSendOtp} disabled={sendOtpLoading || otpSent} className="bg-maroon hover:bg-maroon-dark">
                        {otpSent ? "Enter Verification Code" : sendOtpLoading ? "Sending OTP..." : "Send OTP"}
                    </Button>
                ) : (
                    <Button
                        type="submit"
                        disabled={isSubmitting || isFormSubmitting}
                        className="bg-maroon hover:bg-maroon-dark"
                    >
                        {isSubmitting || isFormSubmitting ? "Scheduling..." : "Schedule Visit"}
                    </Button>
                )}
            </div>
        </form>
    );
}
