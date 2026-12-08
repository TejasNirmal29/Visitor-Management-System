// import AdminSubHeader from "@/components/AdminSubHeader";
// import { lazy, Suspense, useEffect, useState } from "react";
// // import FaceCapture from "@/components/visitor/FaceCapture";
// const FaceCapture = lazy(() => import("@/components/visitor/FaceCapture"))
// import CheckInForm from "@/components/appointment/CheckInForm";
// import { useEmpoyeeSendOtpMutation, useEmpoyeeVerifyOtpMutation, usePreScheduleVisitorMutation, useVisitorCheckInMutation, useVisitorSendOtpMutation, useVisitorVerifyOtpMutation } from "@/lib/features/visitor-check-in/visitorApi";
// import z from "zod";
// import { useForm } from "react-hook-form";
// import { zodResolver } from "@hookform/resolvers/zod";
// import { Button } from "@/components/ui/button";
// import { format } from "date-fns";
// import { Plus } from "lucide-react";
// import { useSelector } from "react-redux";
// import { selectUser } from "@/lib/features/auth/authSlice";
// import { Input } from "@/components/ui/input";
// import { visitorSchema } from "@/schema/visitorSchema";
// import { type SearchEmployee } from "@/lib/features/employee/employeeApi";
// // import EmployeeSearchSelect from "@/components/EmployeeSearchSelect";

// type AppointmentFormValues = z.infer<
//     typeof visitorSchema
// >;

// export default function CheckIn() {
//     const user = useSelector(selectUser);
//     const isSuperAdmin = user?.role === "super_admin";
//     const isGoogleCalendarConnected = user?.google_calendar_connected === true;
//     const [activeTab, setActiveTab] = useState(isSuperAdmin ? "walkin" : "walkin");
//     const [capturedImage, setCapturedImage] = useState<string | null>(null);
//     const [capturedFile, setCapturedFile] = useState<File | null>(null);
//     const [walkinStep, setWalkinStep] = useState<"camera" | "form">("camera");
//     const [otp, setOtp] = useState(["", "", "", "", "", ""]);
//     const [otpSent, setOtpSent] = useState(false);
//     const [otpVerified, setOtpVerified] = useState(false);
//     const [visitorOtp, setVisitorOtp] = useState(["", "", "", "", "", ""]);
//     const [visitorOtpSent, setVisitorOtpSent] = useState(false);
//     const [visitorEmailVerified, setVisitorEmailVerified] = useState(false);
//     const [visitorResendLoading, setVisitorResendLoading] = useState(false);
//     const [visitorResendTimer, setVisitorResendTimer] = useState(30);
//     const [date, setDate] = useState<Date>();
//     const [time, setTime] = useState("");
//     const [resendLoading, setResendLoading] = useState(false);
//     const [resendTimer, setResendTimer] = useState(30);
//     const [selectedEmployee, setSelectedEmployee] = useState<SearchEmployee | null>(null);
//     const [sendOtp, { isLoading: sendOtpLoading }] = useEmpoyeeSendOtpMutation();
//     const [verifyOtp, { isLoading: verifyOtpLoading }] = useEmpoyeeVerifyOtpMutation();
//     const [sendVisitorOtp, { isLoading: sendVisitorOtpLoading }] = useVisitorSendOtpMutation();
//     const [verifyVisitorOtp, { isLoading: verifyVisitorOtpLoading }] = useVisitorVerifyOtpMutation();
//     const [createAppointment, { isLoading }] = useVisitorCheckInMutation();
//     const [createPreschedule, { isLoading: isPreScheduling }] = usePreScheduleVisitorMutation();

//     const walkinSchema = visitorSchema.extend({
//         purpose: z.string().min(1, "Purpose is required"),
//     });

//     const prescheduleSchema = visitorSchema.omit({
//         purpose: true,
//     });

//     const {
//         register,
//         handleSubmit,
//         reset,
//         control,
//         setValue,
//         watch,
//         formState: { isValid, errors }
//     } = useForm<AppointmentFormValues>({
//         resolver: zodResolver(
//             activeTab === "preschedule"
//                 ? prescheduleSchema
//                 : walkinSchema
//         ),

//         defaultValues: {
//             first_name: "",
//             last_name: "",
//             phone: "",
//             email: "",
//             position: "",
//             company: "",
//             purpose: "",
//             is_laptop: false,
//             make: "",
//             model: "",
//             serial_no: "",
//             is_vehicle: false,
//             vehicle_no: "",
//             employee_id: "",
//             // department_id: "",
//         },
//     });

//     const hasLaptop = watch("is_laptop") ?? false;
//     const hasVehicle = watch("is_vehicle") ?? false;
//     const visitorEmail = watch("email");

// useEffect(() => {
//     setVisitorEmailVerified(false);
//     setVisitorOtpSent(false);
//     setVisitorOtp(["", "", "", "", "", ""]);
// }, [visitorEmail]);

//     const resetForm = () => {
//         reset({
//             first_name: "",
//             last_name: "",
//             phone: "",
//             email: "",
//             position: "",
//             purpose: "",
//             company: "",
//             is_laptop: false,
//             make: "",
//             model: "",
//             serial_no: "",
//             is_vehicle: false,
//             vehicle_no: "",
//             employee_id: "",
//             // department_id: "",
//         });

//         setDate(undefined);
//         setTime("");
//         setActiveTab("walkin");
//         setCapturedImage(null);
//         setCapturedFile(null);
//         setWalkinStep("camera");

//         setOtp(["", "", "", "", "", ""]);
//         setOtpSent(false);
//         setOtpVerified(false);
//     };

//     const onSubmit = async (
//         data: AppointmentFormValues
//     ) => {
//         try {
//             if (activeTab === "walkin") {
//                 const hasValidLaptopDetails =
//                     data.is_laptop &&
//                     (data.make ?? "").trim() &&
//                     (data.model ?? "").trim() &&
//                     (data.serial_no ?? "").trim();

//                 const hasValidVehicleDetails =
//                     data.is_vehicle &&
//                     (data.vehicle_no ?? "").trim();
//                 const formData = new FormData();

//                 formData.append("first_name", data.first_name);
//                 formData.append("last_name", data.last_name);
//                 formData.append("email", data.email);
//                 formData.append("phone", data.phone);
//                 formData.append("purpose", data.purpose || "");


//                 formData.append("company", data.company || "");
//                 formData.append("position", data.position || "");

//                 formData.append("employee_id", data.employee_id || "");

//                 /* IMPORTANT */
//                 formData.append(
//                     "is_laptop",
//                     String(!!hasValidLaptopDetails)
//                 );

//                 formData.append(
//                     "is_vehicle",
//                     String(!!hasValidVehicleDetails)
//                 );

//                 if (capturedFile) {
//                     formData.append(
//                         "visitor_photo",
//                         capturedFile
//                     );
//                 }

//                 if (hasValidLaptopDetails) {
//                     formData.append(
//                         "make",
//                         (data.make ?? "").trim()
//                     );

//                     formData.append(
//                         "model",
//                         (data.model ?? "").trim()
//                     );

//                     formData.append(
//                         "serial_no",
//                         (data.serial_no ?? "").trim()
//                     );
//                 } else {
//                     formData.append("make", "");
//                     formData.append("model", "");
//                     formData.append("serial_no", "");
//                 }

//                 if (hasValidVehicleDetails) {
//                     formData.append(
//                         "vehicle_no",
//                         (data.vehicle_no ?? "").trim()
//                     );
//                 } else {
//                     formData.append("vehicle_no", "");
//                 }

//                 await createAppointment(
//                     formData
//                 ).unwrap();
//             } else {

//                 if (!otpVerified) {
//                     return;
//                 } else {
//                     if (!date || !time || !otpVerified) {
//                         return;
//                     }

//                     const date_time = new Date(
//                         `${format(date, "yyyy-MM-dd")}T${time}`
//                     ).toISOString();

//                     const payload = {
//                         date_time,
//                         employee_email: selectedEmployee?.email ?? "",
//                         // purpose: data.purpose,
//                         visitors: [
//                             {
//                                 first_name: data.first_name,
//                                 last_name: data.last_name,
//                                 email: data.email,
//                                 phone: data.phone,
//                                 company: data.company,
//                                 position: data.position,
//                             },
//                         ],
//                         login_user: user?.id ?? ""
//                     };

//                     await createPreschedule(payload).unwrap();
//                 }


//             }
//             resetForm();
//         } catch (err) {
//             console.error(err);
//         }
//     };

//     const handleSendOtp = async () => {
//         try {
//             if (!selectedEmployee?.email) return;

//             await sendOtp({
//                 employee_email: selectedEmployee.email,
//             }).unwrap();

//             setOtpSent(true);

//         } catch (err) {
//             console.error(err);
//         }
//     };

//     const handleSendVisitorOtp = async () => {
//         try {
//             const email = watch("email");

//             if (!email) return;

//             await sendVisitorOtp({
//                 email,
//             }).unwrap();

//             setVisitorOtpSent(true);

//         } catch (err) {
//             console.error(err);
//         }
//     };

//     const handleVerifyVisitorOtp = async () => {
//         try {
//             const enteredOtp = visitorOtp.join("");

//             await verifyVisitorOtp({
//                 email: watch("email"),
//                 otp: enteredOtp,
//             }).unwrap();

//             setVisitorEmailVerified(true);

//         } catch (err) {
//             console.error(err);
//         }
//     };

//     const handleResendVisitorOtp = async () => {
//         try {
//             setVisitorResendLoading(true);

//             await sendVisitorOtp({
//                 email: watch("email"),
//             }).unwrap();

//             setVisitorOtp(["", "", "", "", "", ""]);

//             setVisitorResendTimer(30);

//         } catch (err) {
//             console.error(err);
//         } finally {
//             setVisitorResendLoading(false);
//         }
//     };

//     const handleResendOtp = async () => {
//         try {
//             setResendLoading(true);

//             await sendOtp({
//                 employee_email: selectedEmployee?.email ?? "",
//             }).unwrap();

//             // reset otp boxes
//             setOtp(["", "", "", "", "", ""]);

//             // restart timer
//             setResendTimer(30);

//             // focus first box
//             const firstInput = document.getElementById(
//                 "otp-0"
//             ) as HTMLInputElement;

//             firstInput?.focus();

//         } catch (error) {
//             console.log(error);
//         } finally {
//             setResendLoading(false);
//         }
//     };

//     const handleVerifyOtp = async () => {
//         try {
//             const enteredOtp = otp.join("");

//             await verifyOtp({
//                 email: selectedEmployee?.email ?? "",
//                 otp: enteredOtp,
//             }).unwrap();

//             setOtpVerified(true);

//         } catch (err) {
//             console.error(err);
//         }
//     };

//     const isPrescheduleReady =
//         isValid &&
//         otpVerified &&
//         date &&
//         time;

//     useEffect(() => {
//         if (!isSuperAdmin) {
//             setActiveTab("walkin");
//         }
//     }, [isSuperAdmin]);

//     useEffect(() => {
//         let interval: NodeJS.Timeout;

//         if (otpSent && resendTimer > 0) {
//             interval = setInterval(() => {
//                 setResendTimer((prev) => prev - 1);
//             }, 1000);
//         }

//         return () => clearInterval(interval);
//     }, [otpSent, resendTimer]);

//     useEffect(() => {
//         let interval: NodeJS.Timeout;

//         if (visitorOtpSent && visitorResendTimer > 0) {
//             interval = setInterval(() => {
//                 setVisitorResendTimer((prev) => prev - 1);
//             }, 1000);
//         }

//         return () => clearInterval(interval);
//     }, [visitorOtpSent, visitorResendTimer]);

//     return (
//         <section className="mb-10">
//             <AdminSubHeader
//                 showBack={true}
//                 to="/admin"
//                 heading="Check-in"
//                 subh="Create Walk-in or Pre-Schedule Appointment"
//             />

//             <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6">
//                 <div
//                     className={`grid gap-6 items-start ${isSuperAdmin
//                         ? "grid-cols-1 sm:grid-cols-[190px_1fr] md:grid-cols-[190px_1fr]"
//                         : "grid-cols-1"
//                         }`}
//                 >

//                     {/* Custom Tabs */}
//                     {isSuperAdmin && (
//                         <div className="sticky top-20 z-8999 flex sm:flex-col gap-2 rounded-xl border bg-white p-3 shadow-sm space-y-2 h-fit">

//                             <button
//                                 type="button"
//                                 onClick={() => setActiveTab("walkin")}
//                                 className={`w-full flex items-center justify-start rounded-md h-9 px-4 text-sm font-medium transition-all ${activeTab === "walkin"
//                                     ? "bg-[#701a40] text-white shadow-sm"
//                                     : "text-[#701a40] bg-muted"
//                                     }`}
//                             >
//                                 Walk-In
//                             </button>

//                             <button
//                                 type="button"
//                                 onClick={() => setActiveTab("preschedule")}
//                                 className={`w-full flex items-center justify-start rounded-md px-4 h-9 text-sm font-medium transition-all ${activeTab === "preschedule"
//                                     ? "bg-[#701a40] text-white shadow-sm"
//                                     : "text-[#701a40] bg-muted"
//                                     }`}
//                             >
//                                 Pre-Schedule
//                             </button>

//                         </div>
//                     )}

//                     <form
//                         onSubmit={handleSubmit(onSubmit)}
//                         className="h-full flex flex-col"
//                     >

//                         <div className="min-w-0">
//                             {/* WALKIN CONTENT */}
//                             {activeTab === "walkin" && (
//                                 <div className="">
//                                     {
//                                         walkinStep === "camera" ? (
//                                             <Suspense
//                                                 fallback={
//                                                     <div className="flex items-center justify-center py-10">
//                                                         Loading camera...
//                                                     </div>
//                                                 }
//                                             >
//                                                 <FaceCapture
//                                                     isSuperAdmin={isSuperAdmin}
//                                                     onComplete={(file, image) => {
//                                                         setCapturedImage(image);
//                                                         setCapturedFile(file);
//                                                         setWalkinStep("form");
//                                                     }}
//                                                 />
//                                             </Suspense>
//                                         ) : (
//                                             <div className="space-y-4">
//                                                 {/* Captured preview */}
//                                                 {capturedImage && (
//                                                     <div className="flex">
//                                                         <img
//                                                             src={capturedImage}
//                                                             alt="Visitor"
//                                                             className="w-28 h-28 rounded-xl object-cover border"
//                                                         />
//                                                     </div>
//                                                 )}

//                                                 <CheckInForm
//     control={control}
//     register={register}
//     setValue={setValue}
//     hasLaptop={hasLaptop}
//     hasVehicle={hasVehicle}
//     selectedEmployee={selectedEmployee}
//     setSelectedEmployee={setSelectedEmployee}
//     errorMsg={errors?.employee_id?.message ?? null}

//     showVisitorEmailVerification={true}
//     visitorOtpSent={visitorOtpSent}
//     visitorEmailVerified={visitorEmailVerified}
//     handleSendVisitorOtp={handleSendVisitorOtp}
//     sendVisitorOtpLoading={sendVisitorOtpLoading}

//     visitorOtp={visitorOtp}
//     setVisitorOtp={setVisitorOtp}
//     verifyVisitorOtpLoading={verifyVisitorOtpLoading}
//     visitorResendLoading={visitorResendLoading}
//     visitorResendTimer={visitorResendTimer}
//     handleVerifyVisitorOtp={handleVerifyVisitorOtp}
//     handleResendVisitorOtp={handleResendVisitorOtp}

//     watch={watch}
// />

//                                                 <Button
//                                                     type="button"
//                                                     variant="outline"
//                                                     className=""
//                                                     onClick={() => {
//                                                         setCapturedImage(null);
//                                                         setCapturedFile(null);
//                                                         setWalkinStep("camera");
//                                                     }}
//                                                 >
//                                                     Retake Photo
//                                                 </Button>
//                                             </div>
//                                         )
//                                     }
//                                 </div>
//                             )}

//                             {/* PRESCHEDULE CONTENT */}
//                             {activeTab === "preschedule" && (
//                                 <div className="">

//                                     <CheckInForm
//                                         control={control}
//                                         register={register}
//                                         setValue={setValue}
//                                         hasLaptop={hasLaptop}
//                                         hasVehicle={hasVehicle}
//                                         selectedEmployee={selectedEmployee}
//                                         setSelectedEmployee={setSelectedEmployee}
//                                         errorMsg={errors?.employee_id?.message ?? null}
//                                         // showScheduleFields={true}
//                                         // date={date}
//                                         // setDate={setDate}
//                                         // time={time}
//                                         // setTime={setTime}
//                                     />

//                                     {otpSent && !otpVerified && (
//                                         <div className="rounded-2xl border bg-white p-5 space-y-5 mt-2 max-w-xl">
//                                             <div>
//                                                 <h3 className="font-semibold text-lg">
//                                                     Verify OTP
//                                                 </h3>

//                                                 <p className="text-sm text-muted-foreground">
//                                                     Enter the 6 digit OTP sent to employee email
//                                                 </p>
//                                             </div>

//                                             <div className="flex items-center gap-2">
//                                                 {otp.map((digit, index) => (
//                                                     <Input
//                                                         key={index}
//                                                         id={`otp-${index}`}
//                                                         value={digit}
//                                                         maxLength={1}
//                                                         className="w-12 h-12 text-center border-[#c5c5ce] font-semibold rounded-md text-sm text-[#1a1a2e] bg-[#fafafa] transition-all duration-200"
//                                                         onChange={(e) => {
//                                                             const value = e.target.value.replace(/\D/g, "");

//                                                             const newOtp = [...otp];
//                                                             newOtp[index] = value;

//                                                             setOtp(newOtp);

//                                                             // move forward
//                                                             if (value && index < 5) {
//                                                                 const next = document.getElementById(
//                                                                     `otp-${index + 1}`
//                                                                 );

//                                                                 (next as HTMLInputElement)?.focus();
//                                                             }
//                                                         }}
//                                                         onKeyDown={(e) => {
//                                                             // backspace handling
//                                                             if (e.key === "Backspace") {

//                                                                 // if current box has value -> clear it
//                                                                 if (otp[index]) {
//                                                                     const newOtp = [...otp];
//                                                                     newOtp[index] = "";

//                                                                     setOtp(newOtp);

//                                                                     return;
//                                                                 }

//                                                                 // move to previous box
//                                                                 if (index > 0) {
//                                                                     const prev = document.getElementById(
//                                                                         `otp-${index - 1}`
//                                                                     ) as HTMLInputElement;

//                                                                     prev?.focus();

//                                                                     const newOtp = [...otp];
//                                                                     newOtp[index - 1] = "";

//                                                                     setOtp(newOtp);
//                                                                 }
//                                                             }
//                                                         }}
//                                                     />
//                                                 ))}

//                                                 <Button
//                                                     type="button"
//                                                     onClick={handleVerifyOtp}
//                                                     disabled={
//                                                         otp.join("").length !== 6 ||
//                                                         verifyOtpLoading
//                                                     }
//                                                     className="bg-maroon hover:bg-maroon-dark"
//                                                 >
//                                                     {verifyOtpLoading
//                                                         ? "Verifying..."
//                                                         : "Verify OTP"}
//                                                 </Button>
//                                             </div>


//                                             <div className="flex items-center gap-3">
//                                                 <p className="text-sm text-muted-foreground">
//                                                     Didn&apos;t receive OTP?
//                                                 </p>

//                                                 <Button
//                                                     type="button"
//                                                     variant="link"
//                                                     onClick={handleResendOtp}
//                                                     disabled={resendTimer > 0 || resendLoading}
//                                                     className="p-0 h-auto text-[#8b1a30]"
//                                                 >
//                                                     {resendLoading
//                                                         ? "Resending..."
//                                                         : resendTimer > 0
//                                                             ? `Resend in ${resendTimer}s`
//                                                             : "Resend OTP"}
//                                                 </Button>
//                                             </div>

//                                         </div>
//                                     )}
//                                 </div>
//                             )}


//                             {/* Footer */}
//                             {(activeTab === "preschedule" || walkinStep === "form") && (
//                                 <div className={`border-t border-gray-200 max-w-xl mt-4 py-4 flex gap-2`}>

//                                     {/* PRESCHEDULE SEND OTP BUTTON */}
//                                     {/* {activeTab === "preschedule" &&
//                                         isSuperAdmin &&
//                                         !otpSent ? (
//                                         <Button
//                                             type="button"
//                                             onClick={handleSendOtp}
//                                             disabled={
//                                                 sendOtpLoading ||
//                                                 !watch("employee_id")
//                                             }
//                                             className=" bg-maroon hover:bg-maroon-dark"
//                                         >
//                                             {sendOtpLoading
//                                                 ? "Sending OTP..."
//                                                 : "Send OTP"}
//                                         </Button>
//                                     ) : null} */}

//                                     {activeTab === "preschedule" &&
//                                         isSuperAdmin &&
//                                         !otpSent && (
//                                             <>
//                                                 {!isGoogleCalendarConnected ? (
//                                                     <div className="rounded-xl border border-yellow-300 bg-yellow-50 px-4 py-3 max-w-xl">
//                                                         <p className="text-sm font-medium text-yellow-800">
//                                                             Your Google Calendar is not connected.
//                                                         </p>

//                                                         <p className="text-sm text-yellow-700 mt-1">
//                                                             Please connect your Google Calendar first from
//                                                             Settings to enable appointment scheduling.
//                                                         </p>

//                                                         <Button
//                                                             type="button"
//                                                             variant="outline"
//                                                             className="mt-3"
//                                                             onClick={() => {
//                                                                 window.location.href = "/admin/settings";
//                                                             }}
//                                                         >
//                                                             Go to Settings
//                                                         </Button>
//                                                     </div>
//                                                 ) : (
//                                                     <Button
//                                                         type="button"
//                                                         onClick={handleSendOtp}
//                                                         disabled={
//                                                             sendOtpLoading ||
//                                                             !watch("employee_id")
//                                                         }
//                                                         className="bg-maroon hover:bg-maroon-dark"
//                                                     >
//                                                         {sendOtpLoading
//                                                             ? "Sending OTP..."
//                                                             : "Send OTP"}
//                                                     </Button>
//                                                 )}
//                                             </>
//                                         )}

//                                     {/* WALKIN CREATE BUTTON */}
//                                     {activeTab === "walkin" && (
//                                         <Button
//                                             type="submit"
//                                             className=" bg-maroon hover:bg-maroon-dark"
//                                             disabled={
//                                                 isLoading
//                                                 ||
//                                                 !visitorEmailVerified
//                                             }
//                                         >
//                                             {isLoading
//                                                 ? "Creating..."
//                                                 : "Create Appointment"}

//                                             <Plus />
//                                         </Button>
//                                     )}

//                                     {/* PRESCHEDULE BUTTON */}
//                                     {activeTab === "preschedule" &&
//                                         (!isSuperAdmin || otpSent) && (
//                                             <Button
//                                                 type="submit"
//                                                 className=" bg-maroon hover:bg-maroon-dark"
//                                                 disabled={
//                                                     isPreScheduling ||
//                                                     !isPrescheduleReady ||
//                                                     !isGoogleCalendarConnected
//                                                 }
//                                             >
//                                                 {isPreScheduling
//                                                     ? "Scheduling..."
//                                                     : "Schedule Appointment"}

//                                                 <Plus />
//                                             </Button>
//                                         )}

//                                     {/* <Button
//                                         type="button"
//                                         variant="outline"
//                                         className=""
//                                     >
//                                         Cancel
//                                     </Button> */}
//                                 </div>
//                             )}

//                         </div>

//                     </form>
//                 </div>
//             </div>
//         </section>



//     )
// }



import AdminSubHeader from "@/components/AdminSubHeader";
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
const FaceCapture = lazy(() => import("@/components/visitor/FaceCapture"))
import CheckInForm from "@/components/appointment/CheckInForm";
import {
    useVisitorCheckInMutation,
    useVisitorSendOtpMutation,
    useVisitorVerifyOtpMutation,
    type ExistingVisitorProfile,
} from "@/lib/features/visitor-check-in/visitorApi";
// import z from "zod";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Plus, FileCheck2, Check, Upload, X, RotateCcw } from "lucide-react";
import { useSelector } from "react-redux";
import { selectUser } from "@/lib/features/auth/authSlice";
import { walkinSchema } from "@/schema/visitorSchema";
import { type SearchEmployee } from "@/lib/features/employee/employeeApi";
import PreScheduleForm from "@/components/appointment/PrescheduleForm";
import ReceptionistQuickCheckIn from "@/components/appointment/ReceptionistQuickCheckIn";
import type { WalkinFormValues } from "@/schema/visitorSchema";
import { homePathForRole } from "@/contants";
import { notify as toast } from "@/lib/utils/toasts";
import { useGetOrganizationBranchesQuery } from "@/lib/features/branch/branchApi";
import { selectSelectedBranchId } from "@/lib/features/branch/activeBranchSlice";
import { useGetMyOrganizationQuery } from "@/lib/features/platform/platformApi";
import { compressImageFile } from "@/lib/utils/imageCompressor";
import { PlatformTermsConsent, PLATFORM_TERMS_VERSION } from "@/components/visitor/PlatformTermsConsent";

// type AppointmentFormValues = z.infer<
//     typeof visitorSchema
// >;

// const walkinSchema = visitorSchema.extend({
//     purpose: z.string().min(1, "Purpose is required"),
// });

// type AppointmentFormValues = z.infer<typeof walkinSchema>;

export default function CheckIn() {
    const user = useSelector(selectUser);
    const { data: myOrg } = useGetMyOrganizationQuery(undefined, {
        skip: !user?.organization_id,
    });
    const checkinConfig = myOrg?.checkin_form_config;
    
    const canPreschedule = useMemo(() => {
        if (!user || !["admin", "user", "receptionist"].includes(user.role)) {
            return false;
        }
        return Boolean(user?.features?.["pre_schedule_check_in"]);
    }, [user]);

    const showModeTabs = true;
    const isSuperAdmin = user?.role === "super_admin" || user?.role === "admin";
    const [searchParams, setSearchParams] = useSearchParams();
    const tabParam = searchParams.get("tab");
    const initialTab: "walkin" | "returning" | "preschedule" =
        tabParam === "returning" || tabParam === "preschedule" ? tabParam : "walkin";
    const [activeTab, setActiveTab] = useState<"walkin" | "returning" | "preschedule">(initialTab);
    const [showPreScheduleCreateForm, setShowPreScheduleCreateForm] = useState(false);

    useEffect(() => {
        if (tabParam === "returning" || tabParam === "preschedule" || tabParam === "walkin") {
            setActiveTab(tabParam);
        }
    }, [tabParam]);

    const handleTabChange = (nextTab: "walkin" | "returning" | "preschedule") => {
        setActiveTab(nextTab);
        if (nextTab === "preschedule") {
            setShowPreScheduleCreateForm(false);
        }
        setSearchParams((prev) => {
            const next = new URLSearchParams(prev);
            next.set("tab", nextTab);
            return next;
        }, { replace: true });
    };
    
    // Walk-in states ONLY
    const [capturedImage, setCapturedImage] = useState<string | null>(null);
    const [capturedFile, setCapturedFile] = useState<File | null>(null);
    const [docFile, setDocFile] = useState<File | null>(null);
    const [docPreview, setDocPreview] = useState<string | null>(null);
    const [savedProfile, setSavedProfile] = useState<ExistingVisitorProfile | null>(null);
    const docInputRef = useRef<HTMLInputElement>(null);

    // Compliance Documents state
    const [complianceFiles, setComplianceFiles] = useState<Record<string, File>>({});
    const [compliancePreviews, setCompliancePreviews] = useState<Record<string, string>>({});
    const complianceInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
    const [walkinStep, setWalkinStep] = useState<"camera" | "form">(
        import.meta.env.MODE === "e2e" ? "form" : "camera",
    );
    const [visitorOtp, setVisitorOtp] = useState(["", "", "", "", "", ""]);
    const [visitorOtpSent, setVisitorOtpSent] = useState(false);
    const [visitorEmailVerified, setVisitorEmailVerified] = useState(false);
    const [visitorOtpError, setVisitorOtpError] = useState("");
    const [returningVisitorFound, setReturningVisitorFound] = useState(false);
    const [visitorResendLoading, setVisitorResendLoading] = useState(false);
    const [visitorResendTimer, setVisitorResendTimer] = useState(30);
    const globalBranchId = useSelector(selectSelectedBranchId);
    const [branchId, setBranchId] = useState("");
    const [gateId, setGateId] = useState("");
    const isBranchManager = user?.role === "user" && user.branch_access_role === "branch_admin" && Boolean(user.branch_id);
    const [selectedEmployee, setSelectedEmployee] = useState<SearchEmployee | null>(null);
    const checkInSubmissionLock = useRef(false);

    const [sendVisitorOtp, { isLoading: sendVisitorOtpLoading }] = useVisitorSendOtpMutation();
    const [verifyVisitorOtp, { isLoading: verifyVisitorOtpLoading }] = useVisitorVerifyOtpMutation();
    const [createAppointment, { isLoading }] = useVisitorCheckInMutation();
    const { data: branchResponse } = useGetOrganizationBranchesQuery();
    const branches = (branchResponse?.data?.branches ?? []).filter((branch) =>
        branch.is_active && (!isBranchManager || branch.id === user?.branch_id),
    );
    const currentBranch = branches.find((branch) => branch.id === branchId) ?? branches[0];
    const currentMembership = currentBranch?.members.find((member) => member.user_id === user?.id);
    const activeGates = (currentBranch?.gates ?? []).filter((gate) => gate.is_active);

    useEffect(() => {
        if (!branches.length) {
            setBranchId("");
            setGateId("");
        } else if (!isBranchManager && globalBranchId && branches.some((branch) => branch.id === globalBranchId)) {
            setBranchId(globalBranchId);
        } else if (!branches.some((branch) => branch.id === branchId)) {
            setBranchId(branches[0].id);
        }
    }, [branches, branchId, globalBranchId, isBranchManager]);

    useEffect(() => {
        if (!activeGates.some((gate) => gate.id === gateId)) setGateId("");
    }, [activeGates, gateId]);

    useEffect(() => {
        if (!gateId && currentMembership?.gate_ids.length === 1) {
            const usualGate = currentMembership.gate_ids[0];
            if (activeGates.some((gate) => gate.id === usualGate)) setGateId(usualGate);
        }
    }, [activeGates, currentMembership, gateId]);

    // Walk-in form schema
    // const walkinSchema = visitorSchema.extend({
    //     purpose: z.string().min(1, "Purpose is required"),
    // });
    

    const {
        register,
        handleSubmit,
        reset,
        control,
        setValue,
        watch,
        getValues,
        formState: { errors }
    } = useForm<WalkinFormValues>({
        resolver: zodResolver(walkinSchema),
        defaultValues: {
            first_name: "",
            last_name: "",
            phone: "",
            email: "",
            position: "",
            company: "",
            visitor_category: "guest",
            purpose: "",
            is_laptop: false,
            make: "",
            model: "",
            serial_no: "",
            is_vehicle: false,
            vehicle_no: "",
            id_document_type: "none",
            id_document_name: "",
            id_document_number: "",
            employee_id: "",
            other_person_name: "",
            other_person_phone: "",
            other_person_email: "",
            has_no_laptop: false,
            has_no_vehicle: false,
            is_individual: false,
            has_no_company: false,
        },
        mode: "onChange"
    });

    const hasLaptop = useWatch({ control, name: "is_laptop" }) ?? false;
    const hasVehicle = useWatch({ control, name: "is_vehicle" }) ?? false;

    useEffect(() => {
        if (checkinConfig?.require_id_document || checkinConfig?.require_id_document_upload) {
            setValue("id_document_type", "aadhaar");
        }
        if (checkinConfig?.require_laptop) {
            setValue("is_laptop", true);
        }
        if (checkinConfig?.require_vehicle) {
            setValue("is_vehicle", true);
        }
    }, [checkinConfig, setValue]);

    const handleDocFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const rawFile = e.target.files?.[0];
        if (!rawFile) return;

        let file = rawFile;
        if (rawFile.type.startsWith("image/")) {
            file = await compressImageFile(rawFile);
        }

        if (file.size > 5 * 1024 * 1024) {
            toast.error("Document file size must be less than 5 MB");
            return;
        }
        setDocFile(file);
        if (file.type.startsWith("image/")) {
            setDocPreview(URL.createObjectURL(file));
        } else {
            setDocPreview(null);
        }
    };

    const handleRemoveDocFile = () => {
        setDocFile(null);
        setDocPreview(null);
        if (docInputRef.current) docInputRef.current.value = "";
    };

    const handleComplianceFileChange = async (docId: string, e: React.ChangeEvent<HTMLInputElement>) => {
        const rawFile = e.target.files?.[0];
        if (!rawFile) return;

        let file = rawFile;
        if (rawFile.type.startsWith("image/")) {
            file = await compressImageFile(rawFile);
        }

        if (file.size > 5 * 1024 * 1024) {
            toast.error("Compliance document file must be 5 MB or smaller");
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

    const resetForm = () => {
        reset({
            first_name: "",
            last_name: "",
            phone: "",
            email: "",
            position: "",
            purpose: "",
            company: "",
            is_laptop: false,
            make: "",
            model: "",
            serial_no: "",
            is_vehicle: false,
            vehicle_no: "",
            has_no_laptop: false,
            has_no_vehicle: false,
            is_individual: false,
            has_no_company: false,
            id_document_type: "none",
            id_document_name: "",
            id_document_number: "",
            employee_id: "",
            other_person_name: "",
            other_person_phone: "",
            other_person_email: "",
        });

        setCapturedImage(null);
        setCapturedFile(null);
        setDocFile(null);
        setDocPreview(null);
        setSavedProfile(null);
        setComplianceFiles({});
        setCompliancePreviews({});
        if (docInputRef.current) docInputRef.current.value = "";
        setWalkinStep("camera");
        setSelectedEmployee(null);
        setVisitorOtp(["", "", "", "", "", ""]);
        setVisitorOtpSent(false);
        setVisitorEmailVerified(false);
        setVisitorOtpError("");
    };

    // Walk-in form submission
    const onSubmit = async (data: WalkinFormValues) => {
        if (checkInSubmissionLock.current || isLoading) return;
        const isPhoneRequired = checkinConfig?.require_phone !== false;
        if (isPhoneRequired && !data.phone?.trim()) {
            toast.error("Phone number is required by organization policy.");
            return;
        }
        const isEmailRequired = checkinConfig?.require_email !== false;
        if (isEmailRequired && !visitorEmailVerified) {
            toast.error("Verify the visitor’s email before completing check-in.");
            return;
        }
        const isPhotoRequired = checkinConfig?.require_visitor_photo !== false;
        if (isPhotoRequired && !capturedFile) {
            toast.error("A visitor photo is required. Please capture a live photo to continue.");
            setWalkinStep("camera");
            return;
        }
        const isCompanyRequired = checkinConfig?.require_company !== false;
        if (isCompanyRequired && !data.company?.trim()) {
            toast.error("Company name is required by organization policy.");
            return;
        }
        const isHostRequired = checkinConfig?.require_host !== false;
        if (isHostRequired && !data.employee_id) {
            toast.error("Please select whom to meet.");
            return;
        }
        const isPurposeRequired = checkinConfig?.require_purpose !== false;
        if (isPurposeRequired && !data.purpose?.trim()) {
            toast.error("Purpose of meeting is required by organization policy.");
            return;
        }
        const hasSavedDocOnFile = Boolean(
            savedProfile?.id_document_url &&
            data.id_document_type &&
            data.id_document_type === savedProfile.id_document_type
        );

        const isIdDocRequired = Boolean(checkinConfig?.require_id_document || checkinConfig?.require_id_document_upload);
        const isDocUploadRequired = Boolean(checkinConfig?.require_id_document_upload);

        if (isIdDocRequired) {
            if (!data.id_document_type || data.id_document_type === "none" || !data.id_document_number?.trim() || (data.id_document_type === "other" && !data.id_document_name?.trim())) {
                toast.error("An ID document (type, name, and number) is required by organization policy.");
                return;
            }
        }
        if (isDocUploadRequired) {
            if (!docFile && !hasSavedDocOnFile) {
                toast.error("Please upload or take a photo of the ID document.");
                return;
            }
        }
        if (data.id_document_type === "other" && !data.id_document_name?.trim()) {
            toast.error("Enter the document name for the other ID proof.");
            return;
        }

        if (savedProfile?.id_document_type && data.id_document_type === savedProfile.id_document_type) {
            if (savedProfile.id_document_number && data.id_document_number?.trim() !== savedProfile.id_document_number.trim()) {
                const docName =
                    savedProfile.id_document_type === "aadhaar"
                        ? "Aadhaar Card"
                        : savedProfile.id_document_type === "pan"
                            ? "PAN Card"
                            : savedProfile.id_document_type === "driving_license"
                                ? "Driving License"
                                : savedProfile.id_document_type === "passport"
                                    ? "Passport"
                                    : "Government ID";
                toast.error(`A different ${docName} number is already registered for this profile. If carrying an alternate ID today, select a different document type.`);
                return;
            }
        }
        if (checkinConfig?.require_laptop) {
            const laptopProvided = Boolean(data.is_laptop && data.serial_no?.trim());
            if (!laptopProvided && !data.has_no_laptop) {
                toast.error("Please provide laptop serial number or confirm you are not carrying one.");
                return;
            }
        }
        if (checkinConfig?.require_vehicle) {
            const vehicleProvided = Boolean(data.is_vehicle && data.vehicle_no?.trim());
            if (!vehicleProvided && !data.has_no_vehicle) {
                toast.error("Please provide vehicle registration number or confirm you brought no vehicle.");
                return;
            }
        }
        if (checkinConfig?.require_disclaimer && !data.disclaimer_accepted) {
            toast.error("Please review and accept the visitor declaration and safety policy before check-in.");
            return;
        }
        if (!data.platform_terms_accepted) {
            toast.error("Please read and accept Visit MI's Terms & Conditions before check-in.");
            return;
        }
        if (checkinConfig?.require_compliance_documents && checkinConfig.compliance_documents?.length) {
            for (const slot of checkinConfig.compliance_documents) {
                if (slot.is_mandatory) {
                    const hasNewUpload = Boolean(complianceFiles[slot.id]);
                    const hasExisting = Boolean(savedProfile?.compliance_documents?.some((d) => (d.document_id === slot.id || d.id === slot.id) && d.file_url));
                    if (!hasNewUpload && !hasExisting) {
                        toast.error(`Please upload the required compliance document: ${slot.name}`);
                        return;
                    }
                }
            }
        }
        if (!branchId) {
            toast.error("Select an active branch before creating the appointment.");
            return;
        }
        checkInSubmissionLock.current = true;
        try {
            const hasValidLaptopDetails =
                !data.has_no_laptop &&
                Boolean(data.is_laptop || (data.make ?? "").trim() || (data.model ?? "").trim() || (data.serial_no ?? "").trim());

            const hasValidVehicleDetails =
                !data.has_no_vehicle &&
                data.is_vehicle &&
                (data.vehicle_no ?? "").trim();

            const formData = new FormData();

            formData.append("first_name", data.first_name);
            formData.append("last_name", data.last_name);
            formData.append("email", data.email || "");
            formData.append("phone", data.phone || "");
            formData.append("purpose", data.purpose || "");
            formData.append("company", data.company || "");
            formData.append("visitor_category", data.visitor_category || checkinConfig?.default_visitor_category || "guest");
            formData.append("position", data.position || "");
            formData.append("employee_id", data.employee_id || "");
            formData.append("visitor_otp", visitorOtp.join(""));
            if (data.employee_id === "other") {
                formData.append("other_person_name", data.other_person_name?.trim() || "");
                formData.append("other_person_phone", data.other_person_phone?.trim() || "");
                formData.append("other_person_email", data.other_person_email?.trim() || "");
            }
            formData.append("is_laptop", String(!!hasValidLaptopDetails));
            formData.append("is_vehicle", String(!!hasValidVehicleDetails));
            formData.append("has_no_laptop", String(Boolean(data.has_no_laptop)));
            formData.append("has_no_vehicle", String(Boolean(data.has_no_vehicle)));
            formData.append("has_no_company", String(Boolean(data.is_individual || data.has_no_company)));

            if (capturedFile) {
                formData.append("visitor_photo", capturedFile);
            }
            if (data.id_document_type && data.id_document_type !== "none") {
                formData.append("id_document_type", data.id_document_type);
            }
            if (data.id_document_name?.trim()) {
                formData.append("id_document_name", data.id_document_name.trim());
            }
            if (data.id_document_number?.trim()) {
                formData.append("id_document_number", data.id_document_number.trim());
            }
            if (docFile) {
                formData.append("id_document_photo", docFile);
            }

            // ── Compliance Documents Logic ───────────────
            if (checkinConfig?.require_compliance_documents && checkinConfig.compliance_documents?.length) {
                Object.entries(complianceFiles).forEach(([docId, file]) => {
                    if (file) {
                        formData.append(`compliance_file_${docId}`, file);
                    }
                });
                if (savedProfile?.compliance_documents?.length) {
                    const retainedDocs = savedProfile.compliance_documents.filter((d) => !complianceFiles[d.document_id || d.id!]);
                    if (retainedDocs.length > 0) {
                        formData.append("existing_compliance_documents", JSON.stringify(retainedDocs));
                    }
                }
            }

            formData.append("branch_id", branchId);
            if (gateId) formData.append("gate_id", gateId);
            formData.append("disclaimer_accepted", String(Boolean(data.disclaimer_accepted)));
            formData.append("platform_terms_accepted", String(Boolean(data.platform_terms_accepted)));
            formData.append("platform_terms_version", PLATFORM_TERMS_VERSION);

            if (hasValidLaptopDetails) {
                formData.append("make", (data.make ?? "").trim());
                formData.append("model", (data.model ?? "").trim());
                formData.append("serial_no", (data.serial_no ?? "").trim());
            } else {
                formData.append("make", "");
                formData.append("model", "");
                formData.append("serial_no", "");
            }

            if (hasValidVehicleDetails) {
                formData.append("vehicle_no", (data.vehicle_no ?? "").trim());
            } else {
                formData.append("vehicle_no", "");
            }

            formData.append("update_visitor_profile", "true");

            await createAppointment({ slug: user?.slug ?? null, formData }).unwrap();
            resetForm();
            setVisitorOtp(["", "", "", "", "", ""]);
            setVisitorOtpSent(false);
            setVisitorEmailVerified(false);
            toast.success("Visitor check-in completed.");
        } catch (err) {
            const error = err as { status?: unknown; data?: { message?: string } } | undefined;
            const status = error?.status;
            const message = String(error?.data?.message ?? "");

            if (status === 413 || message.toLowerCase().includes("too large") || message.toLowerCase().includes("5 mb")) {
                toast.error("Uploaded document or photo exceeds the allowed size limit (5 MB). Please choose a smaller file.");
            } else {
                toast.error(message || "Unable to check in this visitor. Please check the details and try again.");
            }
        } finally {
            checkInSubmissionLock.current = false;
        }
    };

    const handleSendVisitorOtp = async () => {
        try {
            const email = getValues("email");
            if (!email) return;
            await sendVisitorOtp({ email, slug: user?.slug ?? "" }).unwrap();
            setVisitorOtp(["", "", "", "", "", ""]);
            setVisitorOtpSent(true);
            setVisitorEmailVerified(false);
            setVisitorOtpError("");
            setVisitorResendTimer(30);
            toast.success("Verification code sent. Enter it to verify the visitor’s email.");
        } catch(err) {
             console.error(err);
      const message = (err as { data?: { message?: string } })?.data?.message || "Could not save employee. Please try again.";
            toast.error(message);
        }
    };

    const handleVerifyVisitorOtp = async () => {
        try {
            const email = (getValues("email") || "").trim();
            const result = await verifyVisitorOtp({ email, otp: visitorOtp.join(""), slug: user?.slug ?? "", lookup_existing_profile: true }).unwrap();
            const saved = (result as { existingVisitor?: ExistingVisitorProfile | null })?.existingVisitor ?? (result as { data?: { existingVisitor?: ExistingVisitorProfile | null } })?.data?.existingVisitor ?? null;
            setSavedProfile(saved);
            if (saved) {
                setValue("first_name", saved.first_name, { shouldValidate: true });
                setValue("last_name", saved.last_name, { shouldValidate: true });
                setValue("phone", saved.phone, { shouldValidate: true });
                setValue("position", saved.position || "", { shouldValidate: true });
                setValue("company", saved.company || "", { shouldValidate: true });
                setValue("is_laptop", Boolean(saved.is_laptop), { shouldValidate: true });
                setValue("make", saved.laptop_make || "", { shouldValidate: true });
                setValue("model", saved.laptop_model || "", { shouldValidate: true });
                setValue("serial_no", saved.laptop_serial_no || "", { shouldValidate: true });
                setValue("is_vehicle", Boolean(saved.is_vehicle), { shouldValidate: true });
                setValue("vehicle_no", saved.vehicle_no || "", { shouldValidate: true });
                if (saved.id_document_type) {
                    setValue("id_document_type", saved.id_document_type as never, { shouldValidate: true });
                }
                if (saved.id_document_name) {
                    setValue("id_document_name", saved.id_document_name, { shouldValidate: true });
                }
                if (saved.id_document_number) {
                    setValue("id_document_number", saved.id_document_number, { shouldValidate: true });
                }
                setReturningVisitorFound(true);
            } else {
                setReturningVisitorFound(false);
            }
            setVisitorEmailVerified(true);
            setVisitorOtpError("");
            toast.success(saved ? "Email verified. Saved visitor details have been filled in." : "Visitor email verified.");
        } catch (error) {
            const data = (error as { data?: { message?: string; error?: string } })?.data;
            const message = data?.message || data?.error || "The verification code could not be accepted.";
            const expired = /expired/i.test(message);
            setVisitorOtpError(expired
                ? "This code has expired. Your form is still saved—select Resend OTP below to get a new code and verify again."
                : `${message} You can request a new code below without re-entering your form.`);
            toast.error(expired ? "Verification code expired. Request a new code to continue." : message);
        }
    };

    const handleResendVisitorOtp = async () => {
        try {
            setVisitorResendLoading(true);
            const email = (getValues("email") || "").trim();
            await sendVisitorOtp({ email, slug: user?.slug ?? "" }).unwrap();
            setVisitorOtp(["", "", "", "", "", ""]);
            setVisitorOtpError("");
            setVisitorOtpSent(true);
            setVisitorEmailVerified(false);
            setVisitorResendTimer(30);
            toast.success("A new verification code has been sent.");
        } catch {
            toast.error("Could not resend the verification code. Please try again.");
        } finally {
            setVisitorResendLoading(false);
        }
    };

    useEffect(() => {
        if (!visitorOtpSent || visitorResendTimer <= 0) return;
        const timer = setTimeout(() => setVisitorResendTimer((remaining) => remaining - 1), 1000);
        return () => clearTimeout(timer);
    }, [visitorOtpSent, visitorResendTimer]);

    const visibleActiveTab = activeTab;
    const handleWalkinSubmit = (event: FormEvent<HTMLFormElement>) => {
        void handleSubmit(onSubmit)(event);
    };

    return (
        <section className="mb-10">
            <AdminSubHeader
                showBack={true}
                to={homePathForRole(user?.role)}
                heading="Check-in"
                subh="Choose a new visitor, returning visitor, or an existing prescheduled appointment."
            />

            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6">
                <div
                    className={`grid gap-6 items-start ${showModeTabs
                        ? "grid-cols-1 sm:grid-cols-[190px_1fr] md:grid-cols-[190px_1fr]"
                        : "grid-cols-1"
                        }`}
                >
                    {/* Custom Tabs */}
                    {showModeTabs && (
                        <div className="sticky top-20 z-8999 flex flex-col gap-2 rounded-xl border bg-white p-3 shadow-sm h-fit" role="tablist" aria-label="Visitor check-in type">
                            <button
                                type="button"
                                onClick={() => handleTabChange("walkin")}
                                role="tab"
                                aria-selected={visibleActiveTab === "walkin"}
                                className={`w-full flex items-center justify-start rounded-md h-9 px-4 text-sm font-medium transition-all ${visibleActiveTab === "walkin"
                                    ? "bg-[#701a40] text-white shadow-sm"
                                    : "text-[#701a40] bg-muted"
                                    }`}
                            >
                                New Visitor
                            </button>

                            <button
                                type="button"
                                onClick={() => handleTabChange("returning")}
                                role="tab"
                                aria-selected={visibleActiveTab === "returning"}
                                className={`w-full flex items-center justify-start rounded-md px-4 h-9 text-sm font-medium transition-all ${visibleActiveTab === "returning"
                                    ? "bg-[#701a40] text-white shadow-sm"
                                    : "text-[#701a40] bg-muted"
                                    }`}
                            >
                                Returning Visitor
                            </button>

                            <button
                                type="button"
                                onClick={() => handleTabChange("preschedule")}
                                disabled={!canPreschedule}
                                role="tab"
                                aria-selected={visibleActiveTab === "preschedule"}
                                aria-describedby={!canPreschedule ? "preschedule-feature-note" : undefined}
                                className={`w-full flex items-center justify-start rounded-md px-4 h-9 text-sm font-medium transition-all ${visibleActiveTab === "preschedule"
                                    ? "bg-[#701a40] text-white shadow-sm"
                                    : "text-[#701a40] bg-muted"
                                    } disabled:cursor-not-allowed disabled:opacity-50`}
                            >
                                Prescheduled Visitor
                            </button>
                            {!canPreschedule && <p id="preschedule-feature-note" className="px-2 text-xs text-muted-foreground">Available on plans with prescheduled check-in.</p>}
                        </div>
                    )}

                    {/* WALK-IN TAB */}
                    {visibleActiveTab === "walkin" && (
                        <form onSubmit={handleWalkinSubmit} className="h-full flex flex-col">
                            <div className="min-w-0">
                                {walkinStep === "camera" ? (
                                    <Suspense
                                        fallback={
                                            <div className="flex items-center justify-center py-10">
                                                Loading camera...
                                            </div>
                                        }
                                    >
                                        <FaceCapture
                                            isSuperAdmin={isSuperAdmin}
                                            onSkip={
                                                checkinConfig?.require_visitor_photo === false
                                                    ? () => setWalkinStep("form")
                                                    : undefined
                                            }
                                            onComplete={(file, image) => {
                                                setCapturedImage(image);
                                                setCapturedFile(file);
                                                setWalkinStep("form");
                                            }}
                                        />
                                    </Suspense>
                                ) : (
                                    <div className="space-y-4">
                                        {/* Visitor Photo & Retake Button (at the very top) */}
                                        {capturedImage ? (
                                            <div className="flex items-center justify-between gap-4 max-w-3xl rounded-xl border bg-white p-3 shadow-2xs">
                                                <div className="flex items-center gap-3">
                                                    <img
                                                        src={capturedImage}
                                                        alt="Visitor"
                                                        className="h-16 w-16 rounded-lg object-cover border shadow-xs"
                                                    />
                                                    <div>
                                                        <p className="text-xs font-semibold text-slate-800">Visitor Photo</p>
                                                        <p className="text-[11px] text-slate-500">Live facial photo captured</p>
                                                    </div>
                                                </div>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => {
                                                        setCapturedImage(null);
                                                        setCapturedFile(null);
                                                        setWalkinStep("camera");
                                                    }}
                                                    className="gap-1.5 text-xs font-medium"
                                                >
                                                    <RotateCcw className="size-3.5" />
                                                    Retake Photo
                                                </Button>
                                            </div>
                                        ) : (
                                            <div className="flex items-center justify-between gap-4 max-w-3xl rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-3">
                                                <div>
                                                    <p className="text-xs font-semibold text-slate-700">Visitor Photo</p>
                                                    <p className="text-[11px] text-slate-400">Photo capture was skipped</p>
                                                </div>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => {
                                                        setCapturedImage(null);
                                                        setCapturedFile(null);
                                                        setWalkinStep("camera");
                                                    }}
                                                    className="gap-1.5 text-xs font-medium"
                                                >
                                                    <RotateCcw className="size-3.5" />
                                                    Retake Photo
                                                </Button>
                                            </div>
                                        )}

                                        <div className={`grid max-w-3xl gap-3 rounded-xl border bg-white p-4 ${!isBranchManager && branches.length > 0 && activeGates.length > 0 ? "sm:grid-cols-2" : ""}`}>
                                            {!isBranchManager && branches.length > 0 && (
                                                <label className="space-y-1 text-sm font-medium">
                                                    <span>Branch <span className="text-red-500">*</span></span>
                                                    <select className="h-10 w-full rounded-md border bg-transparent px-3 text-sm" value={currentBranch?.id ?? ""} onChange={(event) => { setBranchId(event.target.value); setGateId(""); }}>
                                                        {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
                                                    </select>
                                                </label>
                                            )}
                                            {activeGates.length > 0 && <label className="space-y-1 text-sm font-medium">Check-in gate (optional)
                                                <select className="h-10 w-full rounded-md border bg-transparent px-3 text-sm" value={gateId} onChange={(event) => setGateId(event.target.value)}>
                                                    <option value="">Select gate</option>
                                                    {activeGates.map((gate) => <option key={gate.id} value={gate.id}>{gate.name}</option>)}
                                                </select>
                                            </label>}
                                            {branches.length === 0 && <p role="alert" className="text-sm text-destructive">No active branches are available for check-in. Ask an organization admin to add a branch.</p>}
                                        </div>

                                        {/* Walk-in Form */}
                                        <CheckInForm
                                            org_slug={user?.slug ?? null}
                                            isWalkIn={true}
                                            checkinConfig={checkinConfig}
                                            savedProfile={savedProfile}
                                            docFile={docFile}
                                            docPreview={docPreview}
                                            onDocFileChange={handleDocFileChange}
                                            onRemoveDocFile={handleRemoveDocFile}
                                            docInputRef={docInputRef}
                                            control={control}
                                            register={register}
                                            setValue={setValue}
                                            hasLaptop={hasLaptop}
                                            hasVehicle={hasVehicle}
                                            selectedEmployee={selectedEmployee}
                                            setSelectedEmployee={setSelectedEmployee}
                                            errorMsg={errors?.employee_id?.message ?? null}
                                            showVisitorEmailVerification={checkinConfig?.require_email !== false || Boolean(watch("email")?.trim())}
                                            visitorOtpSent={visitorOtpSent}
                                            visitorEmailVerified={visitorEmailVerified}
                                            visitorOtpError={visitorOtpError}
                                            returningVisitorFound={returningVisitorFound}
                                            handleSendVisitorOtp={handleSendVisitorOtp}
                                            sendVisitorOtpLoading={sendVisitorOtpLoading}
                                            visitorOtp={visitorOtp}
                                            setVisitorOtp={setVisitorOtp}
                                            verifyVisitorOtpLoading={verifyVisitorOtpLoading}
                                            visitorResendLoading={visitorResendLoading}
                                            visitorResendTimer={visitorResendTimer}
                                            handleVerifyVisitorOtp={handleVerifyVisitorOtp}
                                            handleResendVisitorOtp={handleResendVisitorOtp}
                                            onVisitorEmailChange={() => {
                                                setVisitorEmailVerified(false);
                                                setVisitorOtpSent(false);
                                                setVisitorOtp(["", "", "", "", "", ""]);
                                                setVisitorOtpError("");
                                                setReturningVisitorFound(false);
                                                setSavedProfile(null);
                                            }}
                                            watch={watch}
                                            errors={errors}
                                            branchName={currentBranch?.name}
                                            otherBranches={branches.filter((b) => b.id !== currentBranch?.id).map((b) => b.name)}
                                        />
                                    </div>
                                )}

                                {walkinStep === "form" && checkinConfig?.require_compliance_documents && Boolean(checkinConfig.compliance_documents?.length) && (
                                    <div className="mt-4 max-w-3xl rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-3">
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
                                            {checkinConfig.compliance_documents!.map((doc) => {
                                                const file = complianceFiles[doc.id];
                                                const preview = compliancePreviews[doc.id];
                                                const existingDoc = savedProfile?.compliance_documents?.find((d) => (d.document_id === doc.id || d.id === doc.id));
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

                                {walkinStep === "form" && checkinConfig?.require_disclaimer && (
                                    <div className="mt-4 max-w-3xl rounded-xl border-2 border-amber-300 bg-amber-50/70 p-4 transition-all">
                                        <label htmlFor="walkin-disclaimer-checkbox" className="flex items-start gap-3 cursor-pointer select-none">
                                            <input
                                                type="checkbox"
                                                id="walkin-disclaimer-checkbox"
                                                {...register("disclaimer_accepted", {
                                                    required: checkinConfig.require_disclaimer ? "You must accept the visitor safety declaration." : false,
                                                })}
                                                className="mt-1 size-4 rounded border-gray-300 text-maroon accent-maroon focus:ring-maroon"
                                            />
                                            <div className="text-xs text-gray-800 leading-relaxed">
                                                <span className="font-semibold text-gray-900 block mb-1">
                                                    Visitor Declaration & Safety Agreement <span className="text-rose-500">*</span>
                                                </span>
                                                {checkinConfig.disclaimer_text ||
                                                    "I confirm that the details provided are accurate and agree to follow all visitor safety, security, and confidentiality policies while on the premises."}
                                            </div>
                                        </label>
                                        {errors.disclaimer_accepted && (
                                            <p className="mt-1.5 text-[11px] font-medium text-rose-600 pl-7">
                                                {errors.disclaimer_accepted.message || "Please accept the agreement to continue."}
                                            </p>
                                        )}
                                    </div>
                                )}

                                {walkinStep === "form" && (
                                    <div className="max-w-3xl">
                                        <PlatformTermsConsent
                                            id="walkin-platform-terms-checkbox"
                                            checked={Boolean(watch("platform_terms_accepted"))}
                                            onCheckedChange={(checked) =>
                                                setValue("platform_terms_accepted", checked, { shouldValidate: true })
                                            }
                                            organizationName={myOrg?.name || user?.organization_name}
                                        />
                                    </div>
                                )}

                                {/* Walk-in Footer */}
                                {walkinStep === "form" && (
                                    <div className="border-t border-gray-200 max-w-3xl mt-4 py-4 flex gap-2">
                                        <Button
                                            type="submit"
                                            className="bg-maroon hover:bg-maroon-dark"
                                            disabled={
                                                isLoading ||
                                                (checkinConfig?.require_email !== false && !visitorEmailVerified) ||
                                                (checkinConfig?.require_visitor_photo !== false && !capturedFile)
                                            }
                                        >
                                            {isLoading ? "Creating..." : "Create Appointment"}
                                            <Plus />
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </form>
                    )}

                    {visibleActiveTab === "returning" && (
                        <ReceptionistQuickCheckIn mode="returning" checkinConfig={checkinConfig} />
                    )}

                    {/* Arrival flow reuses the appointment; scheduling remains available as a secondary action. */}
                    {visibleActiveTab === "preschedule" && canPreschedule && (
                        <div className="space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <p className="text-sm text-muted-foreground">Find and check in an already approved appointment.</p>
                                <Button type="button" variant="outline" onClick={() => setShowPreScheduleCreateForm((visible) => !visible)}>
                                    {showPreScheduleCreateForm ? "Back to visitor arrival" : "Create a future appointment"}
                                </Button>
                            </div>
                            {showPreScheduleCreateForm
                                ? <PreScheduleForm />
                                : <ReceptionistQuickCheckIn mode="prescheduled" checkinConfig={checkinConfig} />}
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}
