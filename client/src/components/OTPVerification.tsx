import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2 } from "lucide-react";
import { useLocation } from "react-router-dom";

type OTPVerificationProps = {
    otp: string[];
    setOtp: React.Dispatch<React.SetStateAction<string[]>>;

    // title?: string;
    // description?: string;

    verifyButtonText?: string;
    verifyOtpLoading?: boolean;

    resendLoading?: boolean;
    resendTimer?: number;
    showResend?: boolean;

    handleVerifyOtp: () => void;
    handleResendOtp?: () => void;

    className?: string;
};

export default function OTPVerification({
    otp,
    setOtp,

    // title = "Verify OTP",
    // description = "Enter the 6 digit OTP",

    verifyButtonText = "Verify",
    verifyOtpLoading = false,

    resendLoading = false,
    resendTimer = 0,
    showResend = true,

    handleVerifyOtp,
    handleResendOtp,

    className = "",
}: OTPVerificationProps) {
    const { pathname } = useLocation();
    return (
<>
    <div className={`flex flex-col gap-4 ${pathname !== '/' && 'sm:flex-row'} sm:items-center`}>
        
        {/* OTP Inputs */}
        <div role="group" aria-label="Six-digit verification code" className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            {otp.map((digit, index) => (
                <Input
                    key={index}
                    id={`otp-${index}`}
                    aria-label={`Verification code digit ${index + 1} of 6`}
                    aria-posinset={index + 1}
                    aria-setsize={6}
                    value={digit}
                    maxLength={1}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    className="
                        h-9 w-9
                        sm:h-10 sm:w-10
                        text-center
                        border-input
                        font-semibold
                        rounded-md
                        text-sm
                        text-foreground
                        bg-background
                        transition-all
                        duration-200
                        focus-visible:ring-2
                        focus-visible:ring-ring
                    "
                    onChange={(e) => {
                        const value =
                            e.target.value.replace(/\D/g, "");

                        const newOtp = [...otp];

                        newOtp[index] = value;

                        setOtp(newOtp);

                        // move forward
                        if (value && index < 5) {
                            const next =
                                document.getElementById(
                                    `otp-${index + 1}`
                                );

                            (next as HTMLInputElement)?.focus();
                        }
                    }}
                    onPaste={(event) => {
                        const pasted = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
                        if (!pasted) return;
                        event.preventDefault();
                        const nextOtp = [...otp];
                        pasted.split("").forEach((digit, digitIndex) => {
                            if (index + digitIndex < 6) nextOtp[index + digitIndex] = digit;
                        });
                        setOtp(nextOtp);
                        const focusIndex = Math.min(index + pasted.length, 5);
                        document.getElementById(`otp-${focusIndex}`)?.focus();
                    }}
                    onKeyDown={(e) => {
                        if (e.key === "Backspace") {

                            // clear current
                            if (otp[index]) {
                                const newOtp = [...otp];

                                newOtp[index] = "";

                                setOtp(newOtp);

                                return;
                            }

                            // move previous
                            if (index > 0) {
                                const prev =
                                    document.getElementById(
                                        `otp-${index - 1}`
                                    ) as HTMLInputElement;

                                prev?.focus();

                                const newOtp = [...otp];

                                newOtp[index - 1] = "";

                                setOtp(newOtp);
                            }
                        }
                    }}
                />
            ))}
        </div>

        {/* Verify Button */}
        <Button
            type="button"
            onClick={handleVerifyOtp}
            disabled={
                otp.join("").length !== 6 ||
                verifyOtpLoading
            }
            className="w-full bg-maroon hover:bg-maroon-dark sm:w-auto"
        >
            {verifyOtpLoading
                ? <><Loader2 className="size-4 animate-spin" aria-hidden="true" /><span>Verifying…</span></>
                : verifyButtonText}
        </Button>
    </div>

    {/* Resend Section */}
    {showResend && <div
        className={`
            flex flex-col items-center gap-1
            text-center
            sm:flex-row sm:items-center sm:gap-3 sm:text-left
            ${className}
        `}
    >
        <p className="text-sm text-muted-foreground">
            Didn&apos;t receive OTP?
        </p>

        <Button
            type="button"
            variant="link"
        onClick={handleResendOtp}
            disabled={
                resendTimer > 0 ||
                resendLoading
            }
            className="
                h-auto
                p-0
            text-primary
            "
        >
            {resendLoading
                ? "Resending..."
                : resendTimer > 0
                    ? `Resend in ${resendTimer}s`
                    : "Resend OTP"}
        </Button>
    </div>}
</>
    );
}
