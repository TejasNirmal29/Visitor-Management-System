import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Pencil } from "lucide-react";
import { Link } from "react-router-dom";
import {
  formatLimit,
  formatStorage,
  type Plan,
} from "@/data/demoSaaS";
import DeactivateOrgModal from "@/components/saas/DeactivateOrgModal";
import { toast } from "sonner";

export const planColumns = [
  {
    accessorKey: "name",
    header: "Plan",
    cell: ({ row }: any) => {
      const plan: Plan = row.original;
      return (
        <div className="-space-y-0.5">
          <p className="font-medium text-sm">{plan.name}</p>
          <p className="text-xs text-gray-400 text-wrap max-w-56">
            {plan.description}
          </p>
        </div>
      );
    },
  },
  {
    accessorKey: "no_org_admins",
    header: "Admins",
    cell: ({ row }: any) => (
      <span className="text-sm">{formatLimit(row.original.no_org_admins)}</span>
    ),
  },
  {
    accessorKey: "no_users",
    header: "Users",
    cell: ({ row }: any) => (
      <span className="text-sm">{formatLimit(row.original.no_users)}</span>
    ),
  },
  {
    accessorKey: "no_visitors",
    header: "Visitors",
    cell: ({ row }: any) => (
      <span className="text-sm">{formatLimit(row.original.no_visitors)}</span>
    ),
  },
  {
    accessorKey: "storage_gb",
    header: "Storage",
    cell: ({ row }: any) => (
      <span className="text-sm">{formatStorage(row.original.storage_gb)}</span>
    ),
  },
  {
    accessorKey: "support",
    header: "Support",
    cell: ({ row }: any) => (
      <span className="text-sm text-gray-600">{row.original.support}</span>
    ),
  },
  {
    accessorKey: "monthly_price",
    header: "Monthly",
    cell: ({ row }: any) => (
      <span className="text-sm font-medium">
        ₹{Number(row.original.monthly_price).toLocaleString()}
      </span>
    ),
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
            active
              ? "bg-green-100 text-green-700"
              : "bg-red-100 text-red-700"
          }`}
        >
          {active ? "Active" : "Inactive"}
        </Badge>
      );
    },
    filterFn: (row: any, _id: string, value: string) => {
      if (!value) return true;
      if (value === "active") return row.original.is_active === true;
      if (value === "inactive") return row.original.is_active === false;
      return true;
    },
  },
  {
    id: "actions",
    cell: ({ row, table }: any) => {
      const plan: Plan = row.original;
      const setPlanActive = table.options.meta?.setPlanActive as
        | ((id: string, is_active: boolean) => void)
        | undefined;
      const assignedOrgCount =
        (table.options.meta?.orgCountByPlanId as Record<string, number>)?.[
          plan.id
        ] ?? 0;

      return (
        <div className="flex items-center gap-2 justify-end">
          <Button
            variant="outline"
            size="xs"
            className="hover:bg-maroon hover:text-white cursor-pointer"
            asChild
            title="Edit"
          >
            <Link to={`/admin/plans/${plan.id}/edit`}>
              <Pencil size={14} />
              <span className="ml-1 hidden lg:inline">Edit</span>
            </Link>
          </Button>

          <DeactivateOrgModal
            orgName={plan.name}
            isActive={plan.is_active}
            entityLabel="plan"
            assignedOrgCount={assignedOrgCount}
            onConfirm={() => {
              if (plan.is_active && assignedOrgCount > 0) return;
              setPlanActive?.(plan.id, !plan.is_active);
              toast.success(
                plan.is_active
                  ? `"${plan.name}" deactivated (demo)`
                  : `"${plan.name}" activated (demo)`,
              );
            }}
          />
        </div>
      );
    },
  },
];
