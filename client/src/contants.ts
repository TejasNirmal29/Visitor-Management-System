export const CREDENTIALS = [
    { role: "Super Admin", badge: "super_admin", badgeClass: "super_admin", email: "manjusha.racca@gmail.com", pass: "Password123" },
    { role: "Super Admin", badge: "super_admin", badgeClass: "super_admin", email: "khyati@raccainfotech.com", pass: "Password123" },
    // { role: "Platform Super Admin", badge: "super_admin", badgeClass: "super_admin", email: "rupeshchincholkar07@gmail.com", pass: "Password123" },
    { role: "Org Admin", badge: "admin", badgeClass: "admin", email: "rupeshchincholkar14@gmail.com", pass: "Password@123" },
    { role: "User", badge: "user", badgeClass: "user", email: "rupeshchincholkar689@gmail.com", pass: "Pass@123" },
    // { role: "Employee", badge: "employee", badgeClass: "employee", email: "mgkcode@gmail.com", pass: "Password123" },
] as const;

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
