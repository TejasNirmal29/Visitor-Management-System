import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import AdminSubHeader from "@/components/AdminSubHeader";
import PlanFilters from "@/components/saas/PlanFilters";
import CreateEnterpriseOfferDialog from "@/components/saas/CreateEnterpriseOfferDialog";
import PlansTable from "@/components/saas/PlansTable";
import { useGetEnterpriseOffersQuery, useUpdateEnterpriseOfferStatusMutation, useGetEnterpriseQuotesQuery, useUpdateEnterpriseQuoteStatusMutation } from "@/lib/features/platform/platformApi";
import { notify } from "@/lib/utils/toasts";
import { Button } from "@/components/ui/button";
import {
  useGetPlansPaginatedQuery,
  useUpdatePlanMutation,
} from "@/lib/features/platform/platformApi";

type ColumnFilter = {
  id: string;
  value: string;
};
type ColumnFilterUpdater = ColumnFilter[] | ((current: ColumnFilter[]) => ColumnFilter[]);

const LIMIT = 10;

export default function PlansPage() {
  const [updatePlan] = useUpdatePlanMutation();
  const [updateQuoteStatus] = useUpdateEnterpriseQuoteStatusMutation();
  const [updateOfferStatus] = useUpdateEnterpriseOfferStatusMutation();
  const { data: offerData, isLoading: offersLoading } = useGetEnterpriseOffersQuery({ page: 1, limit: 100 });
  const enterpriseOffers = offerData?.offers ?? [];
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [columnFilters, setColumnFilters] = useState<ColumnFilter[]>([]);
  const [quotesPage, setQuotesPage] = useState(1);
  const [quoteSearchInput, setQuoteSearchInput] = useState("");
  const [debouncedQuoteSearch, setDebouncedQuoteSearch] = useState("");

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuoteSearch(quoteSearchInput);
      setQuotesPage(1);
    }, 350);
    return () => clearTimeout(handler);
  }, [quoteSearchInput]);

  const {
    data: quoteData,
    isLoading: quotesLoading,
    isFetching: quotesFetching,
  } = useGetEnterpriseQuotesQuery({
    page: quotesPage,
    limit: LIMIT,
    search: debouncedQuoteSearch.trim(),
  });
  const enterpriseQuotes = quoteData?.requests ?? [];
  const quoteTotalPages = Math.max(1, quoteData?.pagination.total_pages ?? 1);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 500);
    return () => clearTimeout(handler);
  }, [searchInput]);

  const handleColumnFiltersChange = (updater: ColumnFilterUpdater) => {
    setColumnFilters((current) => typeof updater === "function" ? updater(current) : updater);
    setPage(1);
  };

  const statusFilter = useMemo(
    () => columnFilters.find((f) => f.id === "is_active")?.value || "",
    [columnFilters],
  );

  const isActiveParam = useMemo(() => {
    if (statusFilter === "active") return true;
    if (statusFilter === "inactive") return false;
    return null;
  }, [statusFilter]);

  const { data, isLoading, isFetching } = useGetPlansPaginatedQuery({
    page,
    limit: LIMIT,
    search: debouncedSearch.trim(),
    is_active: isActiveParam,
  });

  const plans = data?.plans ?? [];

  
  const totalPages = Math.max(1, data?.pagination.total_pages ?? 1);

  const currentPage = Math.min(page, totalPages);

  const handleClear = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setPage(1);
  };

  const handlePrevious = () => setPage((prev) => Math.max(prev - 1, 1));
  const handleNext = () =>
    setPage((prev) => (prev < totalPages ? prev + 1 : prev));

  const handleSetPlanActive = async (id: string, is_active: boolean) => {
    await updatePlan({ id, body: { is_active } }).unwrap();
  };

  return (
    <section className="mb-10">
      <AdminSubHeader
        showBack
        to="/admin"
        heading="Subscription Plans"
        subh="Manage monthly and annual organization pricing, account limits, features and plan availability"
      />

      <PlanFilters
        searchInput={searchInput}
        setSearchInput={setSearchInput}
        handleClear={handleClear}
        enterpriseOfferAction={<CreateEnterpriseOfferDialog />}
      />

      <PlansTable
        plans={plans}
        setPage={setPage}
        columnFilters={columnFilters}
        setColumnFilters={handleColumnFiltersChange}
        totalPages={totalPages}
        page={currentPage}
        onPrevious={handlePrevious}
        onNext={handleNext}
        isFetching={isLoading || isFetching}
        setPlanActive={handleSetPlanActive}
      />

      <section id="enterprise-offers" className="mt-8 px-4 lg:px-10 scroll-mt-6">
        <div className="mb-3">
          <h2 className="text-base font-semibold text-gray-900">Enterprise offers</h2>
          <p className="mt-1 text-xs text-muted-foreground">Create organization-specific offers from the Plans page. Draft offers stay private; changing one to Quoted makes it available in that organization’s Billing page.</p>
        </div>
        {offersLoading ? <p className="rounded-xl border bg-white p-4 text-sm text-muted-foreground">Loading Enterprise offers…</p> : enterpriseOffers.length === 0 ? (
          <p className="rounded-xl border bg-white p-4 text-sm text-muted-foreground">No Enterprise offers have been created yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border bg-white">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600"><tr>
                <th className="px-4 py-3">Organization</th><th className="px-4 py-3">Offer</th><th className="px-4 py-3">Base price</th><th className="px-4 py-3">Created</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Action</th>
              </tr></thead>
              <tbody className="divide-y">
                {enterpriseOffers.map((offer) => (
                  <tr key={offer.id}>
                    <td className="px-4 py-3 font-medium"><Link className="text-maroon hover:underline" to={`/admin/organizations/${offer.organization_id}`}>{offer.organization_name}</Link></td>
                    <td className="px-4 py-3">{offer.plan_name}</td>
                    <td className="px-4 py-3">INR ₹{Number(offer.plan_price).toLocaleString("en-IN")} / {offer.billing_interval === "year" ? "year" : "month"} <span className="block text-[11px] text-muted-foreground">before GST</span></td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(offer.created_at).toLocaleDateString()}</td>
                    <td className="px-4 py-3">
                      <select aria-label={`Status for Enterprise offer to ${offer.organization_name}`} className="h-9 rounded-md border bg-white px-2 text-xs" value={offer.status} disabled={offer.status === "converted"} onChange={async (event) => {
                        try {
                          await updateOfferStatus({ id: offer.id, status: event.target.value as "draft" | "quoted" | "closed" | "cancelled" }).unwrap();
                          notify.success(event.target.value === "quoted" ? "Offer quoted; the organization can now see it in Billing." : "Enterprise offer status updated");
                        } catch (error) {
                          const response = error as { data?: { message?: string } };
                          notify.error(response.data?.message || "Could not update Enterprise offer status");
                        }
                      }}>
                        <option value="draft">Draft</option><option value="quoted">Quoted</option><option value="converted" disabled>Accepted</option><option value="closed">Closed</option><option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">{["converted", "closed", "cancelled"].includes(offer.status)
                      ? <Button variant="outline" size="sm" disabled>Edit offer</Button>
                      : <Button variant="outline" size="sm" asChild><Link to={`/admin/enterprise-offers/${offer.id}/edit`}>Edit offer</Link></Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="mt-8 px-4 lg:px-10">
        <div className="mb-3">
          <h2 className="text-base font-semibold text-gray-900">Enterprise quote requests</h2>
          <p className="mt-1 text-xs text-muted-foreground">Review the requested limits and contact details. This request status only tracks follow-up; create and manage the organization-specific offer in the Enterprise offers section above.</p>
        </div>
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label htmlFor="enterprise-quote-search" className="sr-only">Search Enterprise quote requests</label>
          <input
            id="enterprise-quote-search"
            type="search"
            value={quoteSearchInput}
            onChange={(event) => setQuoteSearchInput(event.target.value)}
            placeholder="Search organization, contact, status, or requirements"
            className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-maroon focus:ring-2 focus:ring-maroon/20 sm:max-w-md"
          />
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {quotesFetching && !quotesLoading
              ? "Updating requests…"
              : (quoteData?.pagination.total ?? 0) + " requests"}
          </p>
        </div>
        {quotesLoading ? <p className="rounded-xl border bg-white p-4 text-sm text-muted-foreground">Loading requests…</p> : enterpriseQuotes.length === 0 ? (
          <p className="rounded-xl border bg-white p-4 text-sm text-muted-foreground">
            {debouncedQuoteSearch.trim() ? "No quote requests match your search." : "No Enterprise quote requests yet."}
          </p>
        ) : (
          <>
          <div className="overflow-x-auto rounded-xl border bg-white">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600"><tr>
                <th className="px-4 py-3">Organization</th><th className="px-4 py-3">Contact</th><th className="px-4 py-3">Requested package</th><th className="px-4 py-3">Requirements</th><th className="px-4 py-3">Received</th><th className="px-4 py-3">Request status</th>
              </tr></thead>
              <tbody className="divide-y">
                {enterpriseQuotes.map((request) => (
                  <tr key={request.id}>
                    <td className="px-4 py-3 font-medium text-gray-900">{request.organization_name}<span className="mt-1 block font-mono text-[10px] text-muted-foreground">{request.id}</span></td>
                    <td className="px-4 py-3">{request.contact_name}<a className="mt-1 block text-xs text-maroon hover:underline" href={`mailto:${request.contact_email}`}>{request.contact_email}</a><a className="mt-1 block text-xs text-muted-foreground hover:underline" href={`tel:${request.phone}`}>{request.phone}</a></td>
                    <td className="px-4 py-3 text-xs leading-5">{request.requested_users} users · {request.requested_admins} super admins<br />{request.expected_visitors_per_month.toLocaleString("en-IN")} visitors/month · {request.requested_storage_gb} GB<br />{request.billing_interval === "year" ? "Annual" : "Monthly"} billing preference</td>
                    <td className="max-w-xs whitespace-pre-wrap px-4 py-3 text-xs text-muted-foreground">{request.requirements || "—"}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(request.created_at).toLocaleDateString()}</td>
                    <td className="px-4 py-3"><select aria-label={`Request status for ${request.organization_name}`} className="h-9 rounded-md border bg-white px-2 text-xs" value={request.status} onChange={async (event) => {
                      try {
                        await updateQuoteStatus({ id: request.id, status: event.target.value as typeof request.status }).unwrap();
                        notify.success("Quote request status updated");
                      } catch {
                        notify.error("Could not update quote request status");
                      }
                    }}>
                      <option value="new">New</option><option value="contacted">Contacted</option><option value="quoted">Quoted</option><option value="converted">Converted</option><option value="closed">Closed</option>
                    </select></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium text-slate-600">Page {quotesPage} of {quoteTotalPages}</p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={quotesPage <= 1 || quotesFetching}
                onClick={() => setQuotesPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={quotesPage >= quoteTotalPages || quotesFetching}
                onClick={() => setQuotesPage((current) => Math.min(quoteTotalPages, current + 1))}
              >
                Next
              </Button>
            </div>
          </div>
          </>
        )}
      </section>
    </section>
  );
}
