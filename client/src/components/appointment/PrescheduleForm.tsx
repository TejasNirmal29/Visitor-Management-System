import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
    usePortalPreScheduleVisitorMutation,
    useGetOrganizationDepartmentsQuery,
    useVisitorSendOtpMutation,
    useVisitorVerifyOtpMutation,
} from "@/lib/features/visitor-check-in/visitorApi";
import z from "zod";
import { useEffect, useState } from "react";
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
import { visitorSchema } from "@/schema/visitorSchema";
import EmployeeSearchSelect from "@/components/EmployeeSearchSelect";
import { useSearchEmployeesQuery, type SearchEmployee } from "@/lib/features/employee/employeeApi";
import { useSelector } from "react-redux";
import { selectUser } from "@/lib/features/auth/authSlice";
import VisitorCard from "@/pages/employee/VisitorCard";
import { toast } from "sonner";
import OTPVerification from "@/components/OTPVerification";

const singleVisitorSchema = visitorSchema.pick({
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

// type PreScheduleFormProps = {
//     org_slug: string | null;
// };

export default function PreScheduleForm() {
// export default function PreScheduleForm({ slug }: PreScheduleFormProps) {
    const user = useSelector(selectUser)
     const isGoogleCalendarConnected = user?.google_calendar_connected === true;

    // Schedule fields (Step 1)
    const [date, setDate] = useState<Date>();
    const [time, setTime] = useState("");
    const [selectedEmployee, setSelectedEmployee] = useState<SearchEmployee | null>(null);
    const [isOtherHost, setIsOtherHost] = useState(false);
    const [otherHost, setOtherHost] = useState({ name: "", department: "", phone: "", email: "" });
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
    const [sendOtp, { isLoading: sendOtpLoading }] = useVisitorSendOtpMutation();
    const [verifyOtp, { isLoading: verifyOtpLoading }] = useVisitorVerifyOtpMutation();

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
    const { data: departments = [] } = useGetOrganizationDepartmentsQuery();
    const otpEmail = isOtherHost ? otherHost.email.trim() : selectedEmployee?.email.trim() ?? "";

    useEffect(() => {
        setOtp(["", "", "", "", "", ""]);
        setOtpSent(false);
        setOtpVerified(false);
        setResendTimer(30);
    }, [otpEmail]);

    useEffect(() => {
        if (!otpSent || resendTimer <= 0) return;
        const timer = setTimeout(() => setResendTimer((remaining) => remaining - 1), 1000);
        return () => clearTimeout(timer);
    }, [otpSent, resendTimer]);

    const handleSendOtp = async () => {
        if (!otpEmail) return;
        try {
            await sendOtp({ email: otpEmail }).unwrap();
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
            await sendOtp({ email: otpEmail }).unwrap();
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
            await verifyOtp({ email: otpEmail, otp: otp.join("") }).unwrap();
            setOtpVerified(true);
        } catch (error) {
            console.error(error);
            toast.error("The verification code is invalid or expired.");
        }
    };

    // Form submission
    const onSubmit = async (data: FormValues) => {
        if (!date || !time || (!isOtherHost && !selectedEmployee?.email)) return;
        if (isOtherHost && (!otherHost.name.trim() || !otherHost.department || !otherHost.phone.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(otherHost.email.trim()))) {
            toast.error("Enter the other host’s name, department, phone, and a valid email.");
            return;
        }
        // if (!slug) {
        //     console.error("Organization slug is required for pre-schedule");
        //     return;
        // }

        const date_time = new Date(
            `${format(date, "yyyy-MM-dd")}T${time}`
        ).toISOString();

        try {
            const result = await preScheduleVisitor({
                slug: user?.slug ?? null,
                date_time,
                employee_email: isOtherHost ? "" : selectedEmployee?.email ?? "",
                visitors: data.visitors,
                ...(isOtherHost ? {
                    other_host: {
                        name: otherHost.name.trim(),
                        department: otherHost.department,
                        phone: otherHost.phone.trim(),
                        email: otherHost.email.trim(),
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
            } else {
                toast.success("Appointment scheduled and invitations sent.");
            }

            // Reset everything
            setDate(undefined);
            setTime("");
            setSelectedEmployee(null);
            setIsOtherHost(false);
            setOtherHost({ name: "", department: "", phone: "", email: "" });
            setOtp(["", "", "", "", "", ""]);
            setOtpSent(false);
            setOtpVerified(false);
            reset();
        } catch (err) {
            console.log(err);
            toast.error("Could not schedule the appointment. Please try again.");
        }
    };

    const isStep1Complete = !!date && !!time;

    const isEmployeeSelected = isOtherHost || !!selectedEmployee;

    const isStep2Complete =
        isEmployeeSelected && (isOtherHost || isGoogleCalendarConnected);

    const isStep3Complete = isValid;
    const isOtherHostValid =
        !isOtherHost ||
        (!!otherHost.name.trim() &&
            !!otherHost.department &&
            !!otherHost.phone.trim() &&
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(otherHost.email.trim()));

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
                        Select date, time, and employee to meet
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
                        setSelectedEmployee={setSelectedEmployee}
                        debounced={debounced}
                        setDebounced={setDebounced}
                        onSelectOther={setIsOtherHost}
                    />
                    {!isOtherHost && selectedEmployee && !isGoogleCalendarConnected && (
                        <div className="rounded-xl border border-yellow-300 bg-yellow-50 px-4 py-3">
                            <p className="text-sm font-medium text-yellow-800">Your Google Calendar is not connected.</p>
                            <p className="mt-1 text-sm text-yellow-700">Connect it in Settings to schedule a meeting with this employee.</p>
                            <Button
                                type="button"
                                variant="outline"
                                className="mt-3"
                                onClick={() => { window.location.href = "/org/settings"; }}
                            >
                                Go to Settings
                            </Button>
                        </div>
                    )}
                    {isOtherHost && (
                        <div className="grid grid-cols-1 gap-4 rounded-xl border bg-white p-4 sm:grid-cols-2">
                            <label className="space-y-2 text-sm font-medium">
                                <span>Person to meet</span>
                                <Input value={otherHost.name} onChange={(event) => setOtherHost({ ...otherHost, name: event.target.value })} placeholder="Enter the person's name" required />
                            </label>
                            <label className="space-y-2 text-sm font-medium">
                                <span>Department</span>
                                <Select value={otherHost.department} onValueChange={(department) => setOtherHost({ ...otherHost, department })}>
                                    <SelectTrigger className="h-11 w-full rounded-md"><SelectValue placeholder="Select department" /></SelectTrigger>
                                    <SelectContent className="max-h-72">
                                        {departments.map((department) => <SelectItem key={department.id} value={department.name}>{department.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </label>
                            <label className="space-y-2 text-sm font-medium">
                                <span>Phone</span>
                                <Input type="tel" value={otherHost.phone} onChange={(event) => setOtherHost({ ...otherHost, phone: event.target.value })} placeholder="Enter their phone number" required />
                            </label>
                            <label className="space-y-2 text-sm font-medium">
                                <span>Email</span>
                                <Input type="email" value={otherHost.email} onChange={(event) => setOtherHost({ ...otherHost, email: event.target.value })} placeholder="Enter their email address" required />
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
                        {!isStep1Complete
                            ? "Fill Schedule & Select Employee First"
                            : !isOtherHost && selectedEmployee && !isGoogleCalendarConnected
                                ? "Connect Google Calendar First"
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
