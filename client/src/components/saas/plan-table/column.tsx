import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ColumnFilterMenu } from "@/components/ui/column-filter-menu";
import { Pencil } from "lucide-react";
import { Link } from "react-router-dom";
import {
  formatLimit,
  formatStorage,
  type Plan,
} from "@/data/saasModels";
import DeactivateOrgModal from "@/components/saas/DeactivateOrgModal";

export const planColumns = [
  {
    accessorKey: "name",
    header: "Plan",
    cell: ({ row }: any) => {
      const plan: Plan = row.original;
      return (
        <div className="-space-y-0.5">
          <p className="font-medium text-sm">{plan.name}</p>
          <p className="text-xs text-gray-400 text-wrap max-w-56 truncate">
            {plan.description}
          </p>
        </div>
      );
    },
  },
  {
    accessorKey: "no_org_admins",
    header: "Super admins",
    cell: ({ row }: any) => {
      const plan: Plan = row.original;
      const limit = plan.code === "enterprise" && plan.no_org_admins == null
        ? "Customized"
        : formatLimit(plan.no_org_admins);
      return <span className="text-sm">{limit}</span>;
    },
  },
  {
    accessorKey: "no_users",
    header: "Users",
    cell: ({ row }: any) => (
      <span className="text-sm">{formatLimit(row.original.no_users)}</span>
    ),
  },
  {
    accessorKey: "no_branches",
    header: "Branches",
    cell: ({ row }: any) => (
      <span className="text-sm">{formatLimit(row.original.no_branches)}</span>
    ),
  },
  {
    accessorKey: "no_visitors",
    header: "Visitor quota",
    cell: ({ row }: any) => {
      const plan: Plan = row.original;
      const limit = formatLimit(plan.no_visitors);
      const period = plan.no_visitors == null
        ? plan.code === "enterprise" ? " / year" : ""
        : " / month";
      return <span className="text-sm">{limit}{period}</span>;
    },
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
    accessorKey: "price",
    header: "Price",
    cell: ({ row }: any) => (
      <div className="text-sm font-medium">
        {row.original.list_price != null && row.original.list_price > row.original.price && (
          <span className="mr-1 text-xs text-gray-400 line-through">₹{Number(row.original.list_price).toLocaleString()}</span>
        )}
        ₹{Number(row.original.price).toLocaleString()}
        <span className="ml-1 text-xs font-normal text-gray-500">/ user / {row.original.billing_interval === "year" ? "year" : "month"}</span>
      </div>
    ),
  },
  {
    accessorKey: "trial_days",
    header: "Trial",
    cell: ({ row }: any) => (
      <span className="text-sm">{row.original.trial_days > 0 ? `${row.original.trial_days} days` : "—"}</span>
    ),
  },
  {
    accessorKey: "razorpay_plan_id",
    header: "Razorpay",
    cell: ({ row }: any) => {
      const razorpayPlanId = row.original.razorpay_plan_id as string | null | undefined;
      return razorpayPlanId ? (
        <div className="space-y-0.5">
          <Badge className="border-0 bg-green-100 text-xs font-medium text-green-700">Linked</Badge>
          <p className="max-w-32 truncate font-mono text-[10px] text-gray-500" title={razorpayPlanId}>{razorpayPlanId}</p>
        </div>
      ) : (
        <Badge className="border-0 bg-amber-100 text-xs font-medium text-amber-800">Not linked</Badge>
      );
    },
  },
  {
    accessorKey: "is_active",
    header: ({ column }: any) => {
      const current = (column.getFilterValue() as string) || "all";
      return <ColumnFilterMenu label="Status" value={current} options={[
        { value: "all", label: "All status" },
        { value: "active", label: "Active" },
        { value: "inactive", label: "Inactive" },
      ]} onValueChange={(value) => column.setFilterValue(value === "all" ? undefined : value)} contentClassName="w-40" />;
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
        | ((id: string, is_active: boolean) => void | Promise<void>)
        | undefined;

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
            onConfirm={() => setPlanActive?.(plan.id, !plan.is_active)}
          />
        </div>
      );
    },
  },
];
