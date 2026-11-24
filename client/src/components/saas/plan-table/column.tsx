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
    size: 280,
    minSize: 280,
    cell: ({ row }: any) => {
      const plan: Plan = row.original;
      return (
        <div>
          <div className="flex items-center gap-2">
            <p className="font-medium text-sm">{plan.name}</p>
            <Badge className={plan.is_public ? "border-0 bg-blue-50 text-[10px] text-blue-700" : "border-0 bg-violet-50 text-[10px] text-violet-700"}>
              {plan.is_public ? "Public" : "Private"}
            </Badge>
          </div>
          <p className="max-w-none whitespace-normal text-xs leading-5 text-gray-400 line-clamp-3">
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
    cell: ({ row }: any) => {
      const plan: Plan = row.original;
      const limit = plan.code === "enterprise" && plan.no_users == null
        ? "Customized"
        : formatLimit(plan.no_users);
      return <span className="text-sm">{limit}</span>;
    },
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
      <span className="text-sm">{row.original.storage_gb == null ? "Customized secure storage" : formatStorage(row.original.storage_gb)}</span>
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
    cell: ({ row }: any) => {
      const price = Number(row.original.price) || 0;
      const formattedPrice = price % 1 === 0
        ? price.toLocaleString("en-IN")
        : price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      const listPrice = row.original.list_price != null ? Number(row.original.list_price) : null;
      const formattedListPrice = listPrice != null
        ? (listPrice % 1 === 0 ? listPrice.toLocaleString("en-IN") : listPrice.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
        : null;

      return (
        <div className="text-sm font-medium">
          {listPrice != null && listPrice > price && (
            <span className="mr-1 text-xs text-gray-400 line-through">₹{formattedListPrice}</span>
          )}
          {String(row.original.type ?? row.original.code ?? "").toLowerCase() === "enterprise"
            ? `From ₹${formattedPrice}+`
            : `₹${formattedPrice}`}
          <span className="ml-1 text-xs font-normal text-gray-500">/ organization / {row.original.billing_interval === "year" ? "year" : "month"}</span>
        </div>
      );
    },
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
      if (row.original.inr_mapping_price_mismatch) {
        return <Badge className="border-0 bg-red-100 text-xs font-medium text-red-700">INR price mismatch</Badge>;
      }
      if (!razorpayPlanId && row.original.code === "enterprise" && row.original.is_public) {
        return <Badge className="border-0 bg-blue-50 text-xs font-medium text-blue-700">Quote-based</Badge>;
      }
      return razorpayPlanId ? (
        <div className="space-y-0.5">
          <Badge className="border-0 bg-green-100 text-xs font-medium text-green-700">Linked</Badge>
          <p className="max-w-32 truncate font-mono text-[10px] text-gray-500" title={razorpayPlanId}>{razorpayPlanId}</p>
        </div>
      ) : (
        <Badge className="border-0 bg-slate-100 text-xs font-medium text-slate-700">Offline / Custom</Badge>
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
