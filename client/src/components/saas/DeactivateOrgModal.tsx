import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Ban, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

type DeactivateOrgModalProps = {
  orgName: string;
  isActive: boolean;
  onConfirm: () => void | boolean | Promise<void | boolean>;
  /** Show text label next to icon (detail page) */
  labeled?: boolean;
  /** e.g. organization | plan */
  entityLabel?: string;
  /**
   * When set and > 0 for a plan, show blocked message instead of confirm.
   */
  assignedOrgCount?: number;
};

export default function DeactivateOrgModal({
  orgName,
  isActive,
  onConfirm,
  labeled = false,
  entityLabel = "organization",
  assignedOrgCount = 0,
}: DeactivateOrgModalProps) {
  const [open, setOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isBlocked =
    entityLabel === "plan" && isActive && assignedOrgCount > 0;

  const handleConfirm = async () => {
    if (isBlocked || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const result = await onConfirm();
      if (result === false) return;
      setOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleActivate = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onConfirm();
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isActive) {
    return (
      <Button
        variant="outline"
        size={labeled ? "sm" : "xs"}
        className="hover:bg-green-600 hover:text-white cursor-pointer text-green-700"
        onClick={handleActivate}
        disabled={isSubmitting}
        title="Activate"
      >
        {isSubmitting ? (
          <Loader2 size={14} className="animate-spin" />
        ) : (
          <CheckCircle2 size={14} />
        )}
        {labeled ? "Activate" : null}
      </Button>
    );
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size={labeled ? "sm" : "xs"}
          className="hover:bg-red-600 hover:text-white cursor-pointer text-red-600"
          title="Deactivate"
        >
          <Ban size={14} />
          {labeled ? "Deactivate" : null}
        </Button>
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isBlocked
              ? `Cannot deactivate ${entityLabel}`
              : `Deactivate ${entityLabel}?`}
          </DialogTitle>
          <DialogDescription>
            {isBlocked
              ? "Cannot deactivate while organizations are assigned to this plan."
              : `This ${entityLabel} will be marked inactive. You can activate it again later.`}
          </DialogDescription>

          <div className="pt-2">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">
              {isBlocked ? "Blocked" : "Warning"}
            </p>

            <div
              className={`flex items-start justify-between gap-4 p-3 rounded-lg border ${
                isBlocked
                  ? "border-amber-200 bg-amber-50"
                  : "border-red-200 bg-red-50"
              }`}
            >
              <div className="flex items-start gap-2">
                <Ban
                  size={14}
                  className={`mt-0.5 shrink-0 ${
                    isBlocked ? "text-amber-600" : "text-red-500"
                  }`}
                />
                <div>
                  <p
                    className={`text-sm font-medium ${
                      isBlocked ? "text-amber-800" : "text-red-700"
                    }`}
                  >
                    {isBlocked ? orgName : `Deactivate ${orgName}`}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {isBlocked
                      ? `Assigned to ${assignedOrgCount} organization${assignedOrgCount === 1 ? "" : "s"}. Reassign them to another plan first.`
                      : entityLabel === "plan"
                        ? "Organizations on this plan keep their assignment; new assignments may be blocked."
                        : entityLabel === "admin"
                          ? "They will not be able to sign in until activated again."
                          : "Org admins, receptionists, and employees will lose access immediately."}
                  </p>
                </div>
              </div>

              {isBlocked ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 text-xs"
                  onClick={() => setOpen(false)}
                >
                  Close
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 text-xs text-red-600 border-red-300 hover:bg-red-100"
                  onClick={handleConfirm}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    "Deactivate"
                  )}
                </Button>
              )}
            </div>
          </div>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  );
}
