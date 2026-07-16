import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Eye, Pencil } from "lucide-react";
import { format, parseISO } from "date-fns";
import { Link } from "react-router-dom";
import {
  formatLimit,
  getEffectiveLimits,
  getPlanById,
  type Organization,
  type Plan,
} from "@/data/demoSaaS";
import { getNameInitials } from "@/lib/utils/helperFunctions";
import DeactivateOrgModal from "@/components/saas/DeactivateOrgModal";
import { toast } from "sonner";

function UsageCell({
  used,
  limit,
  unit = "",
}: {
  used: number;
  limit: number | null;
  unit?: string;
}) {
  const pct =
    limit == null || limit === 0
      ? 0
      : Math.min(100, Math.round((used / limit) * 100));

  return (
    <div className="-space-y-0.5 min-w-20">
      <p className="text-sm font-medium">
        {used.toLocaleString()}
        {unit}
        <span className="text-xs text-gray-400 font-normal">
          {" "}
          / {formatLimit(limit)}
          {limit != null ? unit : ""}
        </span>
      </p>
      {limit != null && (
        <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden mt-1">
          <div
            className={`h-full rounded-full ${
              pct >= 90
                ? "bg-red-500"
                : pct >= 75
                  ? "bg-amber-500"
                  : "bg-green-500"
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </div>
  );
}

export const organizationColumns = [
  {
    accessorKey: "name",
    header: "Organization",
    cell: ({ row }: any) => {
      const org: Organization = row.original;
      return (
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full flex items-center justify-center uppercase text-sm font-semibold p-1 bg-gold text-white shrink-0">
            {getNameInitials(org.name.split(" ")[0] || "", org.name.split(" ")[1] || "")}
          </div>
          <div className="-space-y-0.5">
            <p className="font-medium text-sm">{org.name}</p>
            <p className="text-xs text-gray-400">slug- /{org.slug}</p>
            <p className="text-xs text-gray-400">
              {org.contact} · {org.phone}
            </p>
          </div>
        </div>
      );
    },
  },

  {
    accessorKey: "city",
    header: "Location",
    cell: ({ row }: any) => {
      const org: Organization = row.original;
      return (
        <div className="-space-y-0.5">
          <p className="text-sm font-medium">
            {org.city}, {org.state}
          </p>
          <p className="text-xs text-gray-400">{org.country}</p>
        </div>
      );
    },
  },

  {
    id: "plan",
    accessorFn: (row: Organization) => row.plan_id,
    header: ({ column, table }: any) => {
      const current = (column.getFilterValue() as string) || "all";
      const plans = (table.options.meta?.plans as Plan[]) || [];
      const currentPlan = plans.find((p) => p.id === current || p.code === current);
      return (
        <div className="flex items-center gap-2">
          <span>Plan</span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="h-6 min-w-20 text-[10px]"
              >
                {current === "all"
                  ? "All plans"
                  : currentPlan?.name ?? current}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-40 bg-white border shadow-md">
              <DropdownMenuRadioGroup
                value={current}
                onValueChange={(v) =>
                  column.setFilterValue(v === "all" ? undefined : v)
                }
              >
                <DropdownMenuRadioItem value="all" className="text-xs">
                  All plans
                </DropdownMenuRadioItem>
                {plans.map((p) => (
                  <DropdownMenuRadioItem
                    key={p.id}
                    value={p.id}
                    className="text-xs"
                  >
                    {p.name}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      );
    },
    cell: ({ row, table }: any) => {
      const plans = (table.options.meta?.plans as Plan[]) || [];
      const plan =
        plans.find((p) => p.id === row.original.plan_id) ||
        getPlanById(row.original.plan_id);
      return (
        <Badge className="bg-rose-50 text-rose-700 border-0 text-xs font-medium">
          {plan?.name ?? "—"}
        </Badge>
      );
    },
    filterFn: (row: any, _id: string, value: string) => {
      if (!value) return true;
      return row.original.plan_id === value;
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
            : "Suspended";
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
                <DropdownMenuRadioItem value="suspended" className="text-xs">
                  Suspended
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
            active
              ? "bg-green-100 text-green-700"
              : "bg-red-100 text-red-700"
          }`}
        >
          {active ? "Active" : "Suspended"}
        </Badge>
      );
    },
    filterFn: (row: any, _id: string, value: string) => {
      if (!value) return true;
      if (value === "active") return row.original.is_active === true;
      if (value === "suspended") return row.original.is_active === false;
      return true;
    },
  },

  {
    id: "users",
    header: "Users",
    cell: ({ row }: any) => {
      const org: Organization = row.original;
      const limits = getEffectiveLimits(org);
      return (
        <UsageCell used={org.users_used} limit={limits.users} />
      );
    },
  },

  {
    id: "visitors",
    header: "Visitors",
    cell: ({ row }: any) => {
      const org: Organization = row.original;
      const limits = getEffectiveLimits(org);
      return (
        <UsageCell used={org.visitors_used} limit={limits.visitors} />
      );
    },
  },

  {
    id: "storage",
    header: "Storage",
    cell: ({ row }: any) => {
      const org: Organization = row.original;
      const limits = getEffectiveLimits(org);
      return (
        <UsageCell
          used={org.storage_gb_used}
          limit={limits.storage_gb}
          unit=" GB"
        />
      );
    },
  },

  {
    accessorKey: "created_at",
    header: "Since",
    cell: ({ row }: any) => {
      const { created_at } = row.original as Organization;
      return (
        <span className="text-sm text-gray-500">
          {created_at ? format(parseISO(created_at), "MMM yyyy") : "—"}
        </span>
      );
    },
  },

  {
    id: "actions",
    cell: ({ row, table }: any) => {
      const org: Organization = row.original;
      const setOrgActive = table.options.meta?.setOrgActive as
        | ((id: string, is_active: boolean) => void)
        | undefined;

      return (
        <div className="flex items-center gap-2 justify-end">
          <Button
            variant="outline"
            size="xs"
            className="hover:bg-maroon hover:text-white cursor-pointer"
            asChild
            title="View"
          >
            <Link to={`/admin/organizations/${org.id}`}>
              <Eye size={14} />
            </Link>
          </Button>

          <Button
            variant="outline"
            size="xs"
            className="hover:bg-maroon hover:text-white cursor-pointer"
            asChild
            title="Edit"
          >
            <Link to={`/admin/organizations/${org.id}/edit`}>
              <Pencil size={14} />
            </Link>
          </Button>

          <DeactivateOrgModal
            orgName={org.name}
            isActive={org.is_active}
            onConfirm={() => {
              setOrgActive?.(org.id, !org.is_active);
              toast.success(
                org.is_active
                  ? `"${org.name}" deactivated (demo)`
                  : `"${org.name}" activated (demo)`,
              );
            }}
          />
        </div>
      );
    },
  },
];
