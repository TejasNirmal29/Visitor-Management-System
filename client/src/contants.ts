export const ROLES = {
    super_admin: {role:"super_admin", text: "Super Admin", color: "bg-rose-100 border-rose-200 text-rose-700"},
    admin: {role: "admin", text: "Org Admin", color: "bg-violet-100 border-violet-200 text-violet-700"},
    user: {role: "user", text: "User", color: "bg-orange-100 border-orange-200 text-orange-700"},
} as const;

export type UserRole = typeof ROLES[keyof typeof ROLES]['role']

export function homePathForRole(role: UserRole | string | undefined) {
    if (role === "super_admin") return "/admin";
    if (role === "admin") return "/org";
    if (role === "user") return "/user";
    return "/";
}
