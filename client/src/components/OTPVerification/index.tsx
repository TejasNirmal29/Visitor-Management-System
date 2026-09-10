// components/OTPVerification/index.tsx
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { Dispatch, SetStateAction } from "react";
// import { div } from "@tensorflow/tfjs";

export interface OTPVerificationProps {
  otp: string[];
  setOtp: Dispatch<SetStateAction<string[]>>;
  handleVerifyOtp: () => void | Promise<void>;
  handleResendOtp?: () => void | Promise<void>;
  verifyButtonText?: string;
  verifyOtpLoading?: boolean;
  resendLoading?: boolean;
  resendTimer?: number;
  showResend?: boolean;
  className?: string;
}

export default function OTPVerification({
  otp,
  setOtp,
  handleVerifyOtp,
  handleResendOtp,
  verifyButtonText = "Verify",
  verifyOtpLoading = false,
  resendLoading = false,
  resendTimer = 0,
  showResend = true,
  className = "",
}: OTPVerificationProps) {
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Auto-focus first empty input on mount
  useEffect(() => {
    const firstEmptyIndex = otp.findIndex((digit) => !digit);
    const focusIndex = firstEmptyIndex === -1 ? 0 : firstEmptyIndex;
    inputRefs.current[focusIndex]?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChange = (index: number, value: string) => {
    const digit = value.replace(/\D/g, "").slice(-1);

    const newOtp = [...otp];
    newOtp[index] = digit;
    setOtp(newOtp);

    if (digit && index < otp.length - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      const newOtp = [...otp];

      if (otp[index]) {
        newOtp[index] = "";
        setOtp(newOtp);
      } else if (index > 0) {
        newOtp[index - 1] = "";
        setOtp(newOtp);
        inputRefs.current[index - 1]?.focus();
      }
      return;
    }

    if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    }
    if (e.key === "ArrowRight" && index < otp.length - 1) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }

    if (e.key === "Delete") {
      e.preventDefault();
      const newOtp = [...otp];
      newOtp[index] = "";
      setOtp(newOtp);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pastedData = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, otp.length);

    if (pastedData) {
      const newOtp = [...otp];
      for (let i = 0; i < pastedData.length; i++) {
        if (i < otp.length) {
          newOtp[i] = pastedData[i];
        }
      }
      setOtp(newOtp);

      const nextEmptyIndex = newOtp.findIndex((digit) => !digit);
      const focusIndex =
        nextEmptyIndex === -1 ? otp.length - 1 : nextEmptyIndex;
      inputRefs.current[focusIndex]?.focus();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.every((digit) => digit)) {
      handleVerifyOtp();
    }
  };

  return (
    <div className="flex flex-row justify-center">
        <form onSubmit={handleSubmit} className={`space-y-5 ${className}`}>
            <div className="flex flex-3 justify-center gap-2 my-4">
                {otp.map((digit, index) => (
                <input
                    key={index}
                    ref={(el) => {
                    inputRefs.current[index] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleChange(index, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(index, e)}
                    onPaste={handlePaste}
                    onFocus={(e) => e.target.select()}
                    className="w-9 h-11 text-center text-lg font-semibold border-2 border-[#e8e8f0] rounded-lg focus:border-maroon focus:outline-none transition-colors"
                />
                ))}
            </div>

            <Button
                type="submit"
                disabled={otp.some((digit) => !digit) || verifyOtpLoading}
                className="w-full py-3.5 text-white text-sm font-semibold rounded-[10px] tracking-wide cursor-pointer border-none transition-all duration-150"
                style={{
                background: "linear-gradient(135deg, #8b1a30, #6b1223)",
                boxShadow: "0 4px 18px rgba(139,26,48,0.32)",
                }}
            >
                {verifyOtpLoading ? (
                <div className="flex items-center justify-center gap-2">
                    <Spinner className="text-white" />
                    Verifying...
                </div>
                ) : (
                verifyButtonText
                )}
            </Button>

            {showResend && (
                <div className="text-center">
                {resendTimer > 0 ? (
                    <span className="text-sm text-[#7a7a8a]">
                    Resend OTP in {resendTimer}s
                    </span>
                ) : (
                    <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={resendLoading}
                    className="text-sm text-maroon font-medium hover:underline disabled:opacity-50"
                    >
                    {resendLoading ? "Sending..." : "Resend OTP"}
                    </button>
                )}
                </div>
            )}
        </form>
    </div>
  );
}
