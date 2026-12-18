import { type Control,type Path, type FieldValues, type RegisterOptions } from "react-hook-form";
import {type LucideIcon} from "lucide-react"


//input field props
type BaseFieldProps<T extends FieldValues> = {
    name: Path<T>;
    control: Control<T>;
    label?: string;
    placeholder?: string;
    required?: boolean;
    disabled?: boolean;
    rules?: RegisterOptions<T>;
    className?: string; 
}

export type InputFieldProps<T extends FieldValues> = BaseFieldProps<T> & {
    type?: string;
    step?: string;
    icon?: LucideIcon;
    inputClassName?: string;
    rightElement?: React.ReactNode;
    autoComplete?: string;
    onChange?: (value: string) => void;
}

type SelectOption = {
    label: string;
    value: string;
}

export type SelectFieldProps<T extends FieldValues> = BaseFieldProps<T> & {
     name: Path<T>;
  control: Control<T>;
  label?: string;
  placeholder?: string;
  options: SelectOption[];
  disabled?: boolean;
  rules?: RegisterOptions<T>;
}

//input label
export type FieldLabelProp = {
    htmlFor?: string;
    label: string;
    required?: boolean 
}


//auth allowedRoles
export type AllowedRoles = string[];

//admin sub heading
export type AdminSubHeadingProp = {
    showBack: boolean;
    to: string;
    heading: string;
    subh: string;
}

type FeaturesDto = {
    "audit_logs": boolean,
    "mfa_security": boolean,
    "walk_in_check_in": boolean,
    "role_based_access": boolean,
    "email_notifications": boolean,
    "basic_visitor_reports"?: boolean,
    "live_chat"?: boolean,
    "pre_schedule_check_in": boolean,
    "smart_reports"?: boolean,
    "vehicle_records"?: boolean,
}

//auth slice Users
export interface User {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
    phone: string;
    password?: string;
    role: "super_admin" | "admin" | "user";
    last_login: Date | string | null;
    organization_id?: string | null;
    org_admin_id?: string | null;
    is_main_admin?: boolean;
    organization_name?: string | null;
    branch_id?: string | null;
    branch_access_role?: "branch_admin" | "staff" | null;
    branch_name?: string | null;
    features: FeaturesDto | null,
    slug: string | null;
    company?: string;
    department?: string;
    department_id?: string;
    position?: string;
    birth_date?: string;
    google_calendar_connected?: boolean;
    is_2fa_enabled?: boolean;
    mfa_enrollment_required?: boolean;
    is_otp_authentication_email?: boolean;
    recovery_email?: string | null;
    recovery_phone?: string | null;
    is_recovery_email_verified?: boolean;
    is_recovery_phone_verified?: boolean;
    recovery_mandate_pending?: boolean;
    billing_only?: boolean;
    subscription_ends_on?: string | null;
    trial_days_remaining?: number | null;
    is_trial?: boolean;
    is_first_login?: boolean;
}

export interface AuthInitialState {
    user: User | null,
    isAuthenticated: boolean,
    isAuthChecked: boolean,
    loading: boolean,
}


export interface SavedComplianceDocument {
  document_id?: string;
  id?: string;
  name?: string;
  file_url?: string;
  uploaded_at?: string;
  is_mandatory?: boolean;
}

//Appointment table
export interface AppointmentRow {
  // ── Appointment ─────────────────────────────
  appointment_id: string;
  organization_id?: string;
  branch_id?: string | null;
  gate_id?: string | null;
  appointment_created_at: string;
  check_in: string | null;
  check_out: string | null;
  date_time: string;
  is_preschedule: boolean;
  is_approve: boolean;
  is_rejected: boolean;
  /** Per-appointment visit pass identifier. API/database field name retained for compatibility. */
  pass_id: string | null;
  is_blacklisted?: boolean;
  blacklist_reason?: string | null;
  blacklisted_at_check_in?: boolean;
  entry_decision?: "pending" | "allowed" | "denied";
  entry_decided_by?: string | null;
  entry_decided_at?: string | null;
  organization_name?: string | null;
  branch_name?: string | null;
  gate_name?: string | null;
  // ── Employee ───────────────────────────────
  employee_id: string | null;
  employee_position: string | null;
  department: string | null;
  // ── Employee User ──────────────────────────
  employee_first_name: string;
  employee_last_name: string;
  employee_email: string;
  employee_phone: string;
  other_person_name?: string | null;
  other_department?: string | null;
  other_person_phone?: string | null;
  other_person_email?: string | null;
  // ── Visitor ────────────────────────────────
  /** Organization-scoped visitor profile ID; stable across repeat visits in that organization. */
  visitor_id: string;
  visitor_category?: string | null;
  visitor_position: string | null;
  company: string | null;
  is_laptop: boolean;
  laptop_make: string | null;
  laptop_model: string | null;
  laptop_serial_no: string | null;
  is_vehicle: boolean;
  vehicle_no: string | null;
  id_document_type?: string | null;
  id_document_name?: string | null;
  id_document_number?: string | null;
  id_document_url?: string | null;
  compliance_documents?: SavedComplianceDocument[] | null;
  disclaimer_accepted?: boolean;
  disclaimer_accepted_at?: string | null;
  has_no_laptop?: boolean;
  has_no_vehicle?: boolean;
  // ── Visitor User ───────────────────────────
  visitor_first_name: string;
  visitor_last_name: string;
  visitor_email: string;
  visitor_phone: string;
  visitor_img: string;
}

