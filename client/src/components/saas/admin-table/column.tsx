import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Ban, Pencil } from "lucide-react";
import { format, parseISO, formatDistanceToNow } from "date-fns";
import { Link } from "react-router-dom";
import { getNameInitials } from "@/lib/utils/helperFunctions";
import type { PlatformAdmin } from "@/data/saasModels";
import DeactivateOrgModal from "@/components/saas/DeactivateOrgModal";
import { notify as toast } from "@/lib/utils/toasts";

export const platformAdminColumns = [
  {
    accessorKey: "full_name",
    header: "Admin",
    cell: ({ row }: any) => {
      const admin: PlatformAdmin = row.original;
      return (
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full flex items-center justify-center uppercase text-sm font-semibold p-1 bg-gold text-white shrink-0">
            {getNameInitials(admin.first_name, admin.last_name)}
          </div>
          <div className="-space-y-0.5">
            <p className="font-medium text-sm">
              {admin.first_name} {admin.last_name}
            </p>
            <p className="text-xs text-gray-400">{admin.email}</p>
          </div>
        </div>
      );
    },
  },
  {
    accessorKey: "phone",
    header: "Phone",
    cell: ({ row }: any) => (
      <span className="text-sm">{row.original.phone}</span>
    ),
  },
  {
    accessorKey: "birth_date",
    header: "Date of birth",
    cell: ({ row }: any) => {
      const d = row.original.birth_date as string;
      return (
        <span className="text-sm text-gray-600">
          {d ? format(parseISO(d), "dd MMM yyyy") : "—"}
        </span>
      );
    },
  },
  {
    accessorKey: "created_at",
    header: "Since",
    cell: ({ row }: any) => {
      const d = row.original.created_at as string;
      return (
        <span className="text-sm text-gray-500">
          {d ? format(parseISO(d), "MMM yyyy") : "—"}
        </span>
      );
    },
  },
  {
    accessorKey: "last_login",
    header: "Last login",
    cell: ({ row }: any) => {
      const d = row.original.last_login as string | null;
      if (!d) return <span className="text-xs text-gray-300">Never</span>;
      return (
        <span className="text-xs text-gray-500">
          {formatDistanceToNow(parseISO(d), { addSuffix: true })}
        </span>
      );
    },
  },
  {
    accessorKey: "is_active",
    header: ({ column }: any) => {
      const current = (column.getFilterValue() as string) || "all";
      const label =
        current === "all"
          ? "All status"
          : current === "active"
            ? "Active"
            : "Inactive";
      return (
        <div className="flex items-center gap-2">
          <span>Status</span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-6 min-w-20 text-[10px]"
              >
                {label}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-36 bg-white border shadow-md">
              <DropdownMenuRadioGroup
                value={current}
                onValueChange={(v) =>
                  column.setFilterValue(v === "all" ? undefined : v)
                }
              >
                <DropdownMenuRadioItem value="all" className="text-xs">
                  All status
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="active" className="text-xs">
                  Active
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="inactive" className="text-xs">
                  Inactive
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      );
    },
    cell: ({ row }: any) => {
      const active = row.original.is_active as boolean;
      return (
        <Badge
          className={`border-0 text-xs font-medium ${
            active ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
          }`}
        >
          {active ? "Active" : "Inactive"}
        </Badge>
      );
    },
  },
  {
    id: "actions",
    cell: ({ row, table }: any) => {
      const admin: PlatformAdmin = row.original;
      const currentUserId = table.options.meta?.currentUserId as
        | string
        | undefined;
      const setPlatformAdminActive = table.options.meta
        ?.setPlatformAdminActive as
        | ((
            id: string,
            is_active: boolean,
          ) =>
            | { ok: boolean; reason?: string }
            | Promise<{ ok: boolean; reason?: string }>)
        | undefined;
      const isSelf = currentUserId === admin.id;
      const canDeactivateOthers = !isSelf;

      return (
        <div className="flex items-center gap-2 justify-end">
          <Button
            variant="outline"
            size="xs"
            className="hover:bg-maroon hover:text-white cursor-pointer"
            asChild
            title="Edit"
          >
            <Link to={`/admin/admins/${admin.id}/edit`}>
              <Pencil size={14} />
            </Link>
          </Button>

          {canDeactivateOthers ? (
            <DeactivateOrgModal
              orgName={`${admin.first_name} ${admin.last_name}`}
              isActive={admin.is_active}
              entityLabel="admin"
              onConfirm={async () => {
                const result = await setPlatformAdminActive?.(
                  admin.id,
                  !admin.is_active,
                );
                if (!result || !result.ok) {
                  toast.error(result?.reason || "Cannot update admin status");
                  return false;
                }
                toast.success(admin.is_active ? "Admin deactivated successfully." : "Admin activated successfully.");
                return true;
              }}
            />
          ) : (
            <Button
              variant="outline"
              size="xs"
              disabled
              title="You cannot deactivate your own account"
              className="opacity-40 cursor-not-allowed text-red-600"
            >
              <Ban size={14} />
            </Button>
          )}
        </div>
      );
    },
  },
];
