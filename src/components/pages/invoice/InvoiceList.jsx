import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useSelector } from "react-redux";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { _fetchApi } from "@/redux/actions/api";
import { toast } from "sonner";
import {
  Plus,
  Eye,
  Search,
  FileText,
  GitBranch,
  Printer,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Download,
  FileSpreadsheet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatNumber1 } from "@/components/router/utilities";
import moment from "moment";
import { Skeleton } from "@/components/ui/skeleton";
import MultipleSelector from "@/components/ui/multiselect";
import {
  PROCESS_STAGES,
  CREDIT_PROCESS_STAGE,
  WorkflowStatusBadge,
  getWorkflowStatusMeta,
  statusMatchesProcessStage,
} from "@/lib/saleWorkflowStatus.js";
import {
  MemoDateRangeFilter,
  inferDateRange,
  resolvePresetRange,
  writeDateRangeParams,
} from "@/components/pages/account/memoDateFilter";

const STAGE_LEGEND = [...PROCESS_STAGES, CREDIT_PROCESS_STAGE];

const PAYMENT_STATUS_OPTIONS = [
  {
    id: "outstanding",
    label: "Outstanding",
    className: "border-orange-200 bg-orange-50 text-orange-900",
  },
  { id: "unpaid", label: "Unpaid", className: "border-rose-200 bg-rose-50 text-rose-800" },
  {
    id: "partially_paid",
    label: "Partially Paid",
    className: "border-amber-200 bg-amber-50 text-amber-900",
  },
  { id: "paid", label: "Paid", className: "border-emerald-200 bg-emerald-50 text-emerald-800" },
];

const GOODS_ISSUE_STATUSES = new Set([
  "payment_confirmed",
  "invoice_separation",
  "credit_approved",
  "final_invoice",
  "warehouse_picking",
  "dual_signature",
  "goods_released",
  "completed",
]);

const todayDate = () => moment().format("YYYY-MM-DD");

function paymentStatusMeta(status) {
  const key = String(status || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
  return (
    PAYMENT_STATUS_OPTIONS.find((row) => row.id === key) || {
      id: key || "unknown",
      label: status || "—",
      className: "border-slate-200 bg-slate-50 text-slate-600",
    }
  );
}

export default function InvoiceList() {
  const { activeBusiness } = useSelector((state) => state.auth);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [invoices, setInvoices] = useState([]);
  const [creators, setCreators] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(false);
  const searchFromUrl = searchParams.get("search") || "";
  const branchFromUrl = searchParams.get("branchId") || "";
  const createdByFromUrl = searchParams.get("createdBy") || "";
  const statusFromUrl = searchParams.get("status") || "";
  const paymentStatusFromUrl = String(
    searchParams.get("paymentStatus") || "",
  )
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
  const dateFilter = useMemo(
    () =>
      inferDateRange(
        searchParams.get("dateRange"),
        searchParams.get("fromDate"),
        searchParams.get("toDate"),
      ),
    [searchParams],
  );
  const pageFromUrl = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const pageSizeFromUrl = Math.max(
    1,
    Math.min(100, parseInt(searchParams.get("pageSize") || "10", 10)),
  );
  const [searchInput, setSearchInput] = useState(searchFromUrl);
  const searchDebounceRef = useRef(null);
  const didInitDatesRef = useRef(false);

  // Seed URL dates once so filters and fetch stay in sync.
  // Payment-status views default to all dates so older unpaid/partial invoices show.
  useEffect(() => {
    if (didInitDatesRef.current) return;
    didInitDatesRef.current = true;
    const today = todayDate();
    const next = new URLSearchParams(searchParams);
    let changed = false;
    if (next.get("allDates")) {
      next.delete("allDates");
      if (!next.get("dateRange")) next.set("dateRange", "all");
      changed = true;
    }
    const paymentStatus = String(next.get("paymentStatus") || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_");
    const isPaymentView = [
      "paid",
      "unpaid",
      "partially_paid",
      "outstanding",
    ].includes(paymentStatus);
    if (isPaymentView && !next.get("dateRange") && !next.get("fromDate") && !next.get("toDate")) {
      next.set("dateRange", "all");
      changed = true;
    }
    if (next.get("dateRange") === "all") {
      if (changed) setSearchParams(next, { replace: true });
      return;
    }
    if (!next.get("fromDate")) {
      next.set("fromDate", today);
      changed = true;
    }
    if (!next.get("toDate")) {
      next.set("toDate", today);
      changed = true;
    }
    if (changed) setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    setSearchInput(searchFromUrl);
  }, [searchFromUrl]);

  const fetchInvoices = useCallback(() => {
    if (!activeBusiness?.id) return;

    setLoading(true);
    const params = new URLSearchParams({
      facilityId: activeBusiness.id,
      type: "sales",
      page: String(pageFromUrl),
      pageSize: String(pageSizeFromUrl),
    });
    if (dateFilter.dateRange !== "all") {
      if (dateFilter.dateFrom) params.set("fromDate", dateFilter.dateFrom);
      if (dateFilter.dateTo) params.set("toDate", dateFilter.dateTo);
    }
    if (searchFromUrl.trim()) params.set("search", searchFromUrl.trim());
    if (branchFromUrl) params.set("branchId", branchFromUrl);
    if (createdByFromUrl) params.set("createdBy", createdByFromUrl);
    if (
      paymentStatusFromUrl === "paid" ||
      paymentStatusFromUrl === "unpaid" ||
      paymentStatusFromUrl === "partially_paid" ||
      paymentStatusFromUrl === "outstanding"
    ) {
      params.set("paymentStatus", paymentStatusFromUrl);
    }

    _fetchApi(
      `/api/v1/transactions/get-all-transactions-data?${params.toString()}`,
      (response) => {
        setLoading(false);
        if (response.success) {
          setInvoices(response.results || response.data || []);
          setCreators(Array.isArray(response.creators) ? response.creators : []);
        } else {
          toast.error(response.message || "Failed to fetch invoices");
          setInvoices([]);
          setCreators([]);
        }
      },
      (error) => {
        setLoading(false);
        console.error("Error fetching invoices:", error);
        toast.error("Error fetching invoices");
        setInvoices([]);
        setCreators([]);
      },
    );
  }, [
    activeBusiness?.id,
    searchFromUrl,
    branchFromUrl,
    createdByFromUrl,
    paymentStatusFromUrl,
    dateFilter.dateRange,
    dateFilter.dateFrom,
    dateFilter.dateTo,
    pageFromUrl,
    pageSizeFromUrl,
  ]);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  useEffect(() => {
    if (!activeBusiness?.id) return;
    _fetchApi(
      `/account/get/branches?facilityId=${activeBusiness.id}`,
      (res) => {
        if (res.success) setBranches(res.results || []);
      },
      () => {},
    );
  }, [activeBusiness?.id]);

  const userOptions = useMemo(() => {
    const byId = new Map();
    for (const person of creators) {
      const id = String(person?.id || "").trim();
      if (!id || byId.has(id)) continue;
      byId.set(id, {
        id,
        name: person.name || id,
      });
    }
    return [...byId.values()].sort((a, b) =>
      String(a.name || a.id).localeCompare(String(b.name || b.id)),
    );
  }, [creators]);

  const displayInvoices = useMemo(() => {
    // Keep only real sale invoices (INV-123). Hide CN-*, OP-*, INV-OB-*, etc.
    const salesOnly = invoices.filter((inv) =>
      /^INV-\d+$/i.test(String(inv.invoice_ref || "").trim()),
    );
    if (!statusFromUrl) return salesOnly;
    return salesOnly.filter((inv) =>
      statusMatchesProcessStage(
        inv.workflow_status,
        statusFromUrl,
        inv.workflow_payment_type,
      ),
    );
  }, [invoices, statusFromUrl]);

  const pageCount = Math.max(
    1,
    Math.ceil(displayInvoices.length / pageSizeFromUrl) || 1,
  );
  const pageRows = useMemo(() => {
    if (!statusFromUrl) return displayInvoices;
    const start = (pageFromUrl - 1) * pageSizeFromUrl;
    return displayInvoices.slice(start, start + pageSizeFromUrl);
  }, [displayInvoices, pageFromUrl, pageSizeFromUrl, statusFromUrl]);

  const handleSearchChange = (e) => {
    const value = e.target.value;
    setSearchInput(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (value.trim()) {
        next.set("search", value.trim());
        next.set("page", "1");
      } else {
        next.delete("search");
        next.set("page", "1");
      }
      setSearchParams(next, { replace: true });
      searchDebounceRef.current = null;
    }, 400);
  };

  const handlePageChange = (page) => {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(page));
    setSearchParams(next, { replace: true });
  };

  const handlePageSizeChange = (size) => {
    const next = new URLSearchParams(searchParams);
    next.set("pageSize", String(size));
    next.set("page", "1");
    setSearchParams(next, { replace: true });
  };

  const branchOptions = branches.map((b) => ({
    value: String(b.id),
    label: b.branch_name,
  }));
  const selectedBranchIds = branchFromUrl
    ? branchFromUrl.split(",").filter(Boolean)
    : [];
  const selectedBranchOptions = branchOptions.filter((o) =>
    selectedBranchIds.includes(o.value),
  );

  const handleCreatedByChange = (value) => {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set("createdBy", value);
    } else {
      next.delete("createdBy");
    }
    next.set("page", "1");
    setSearchParams(next, { replace: true });
  };

  const handleBranchChange = (opts) => {
    const next = new URLSearchParams(searchParams);
    const ids = (opts || []).map((o) => o.value).join(",");
    if (ids) {
      next.set("branchId", ids);
    } else {
      next.delete("branchId");
    }
    next.set("page", "1");
    setSearchParams(next, { replace: true });
  };

  const applyDateFilter = (nextRange) => {
    const next = new URLSearchParams(searchParams);
    writeDateRangeParams(next, nextRange);
    next.set("page", "1");
    setSearchParams(next, { replace: true });
  };

  const handleDateRangeChange = (value) => {
    const resolved = resolvePresetRange(value, dateFilter);
    applyDateFilter({
      dateRange: value,
      dateFrom: value === "custom" ? dateFilter.dateFrom : resolved.dateFrom,
      dateTo: value === "custom" ? dateFilter.dateTo : resolved.dateTo,
    });
  };

  const handleStatusFilter = (statusId) => {
    const next = new URLSearchParams(searchParams);
    if (statusId && statusId === statusFromUrl) {
      next.delete("status");
    } else if (statusId) {
      next.set("status", statusId);
    } else {
      next.delete("status");
    }
    next.set("page", "1");
    setSearchParams(next, { replace: true });
  };

  const handlePaymentStatusFilter = (statusId) => {
    const next = new URLSearchParams(searchParams);
    const normalized = String(statusId || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_");
    if (normalized && normalized === paymentStatusFromUrl) {
      next.delete("paymentStatus");
    } else if (
      normalized === "paid" ||
      normalized === "unpaid" ||
      normalized === "partially_paid" ||
      normalized === "outstanding"
    ) {
      next.set("paymentStatus", normalized);
    } else {
      next.delete("paymentStatus");
    }
    next.set("page", "1");
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="h-fit w-full">
      <div className="mx-auto h-fit max-w-7xl">
        <div className="h-fit overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-3">
            <div>
              <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-900">
                <FileText className="h-5 w-5 text-[var(--aa-navy)]" />
                {paymentStatusFromUrl
                  ? "Invoice Payments"
                  : "Sales Invoices"}
              </h1>
              <p className="mt-0.5 text-xs text-slate-500">
                {paymentStatusFromUrl
                  ? "View paid, partially paid, and unpaid invoices"
                  : "Pay → separation → warehouse collect"}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                onClick={() => navigate("/app/sales/sale?view=lines")}
                className="flex h-8 items-center gap-1.5 border-0 bg-[var(--aa-accent)] text-sm text-white hover:bg-[var(--aa-accent)]/90"
              >
                <Plus className="h-4 w-4" />
                Create Invoice
              </Button>
            </div>
          </div>

          <div className="border-b border-slate-100 bg-slate-50/60 px-4 py-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Payment
              </span>
              {PAYMENT_STATUS_OPTIONS.map((row) => {
                const active = paymentStatusFromUrl === row.id;
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => handlePaymentStatusFilter(row.id)}
                    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                      row.className
                    } ${
                      active
                        ? "ring-2 ring-offset-1 ring-slate-400"
                        : "opacity-80 hover:opacity-100"
                    }`}
                  >
                    {row.label}
                  </button>
                );
              })}
              {paymentStatusFromUrl ? (
                <button
                  type="button"
                  onClick={() => handlePaymentStatusFilter("")}
                  className="ml-1 text-[11px] text-[var(--aa-navy)] hover:underline"
                >
                  Clear payment
                </button>
              ) : null}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Stage
              </span>
              {STAGE_LEGEND.map((stage) => {
                const active = statusFromUrl === stage.id;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => handleStatusFilter(stage.id)}
                    title={stage.label}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                      stage.badge
                    } ${
                      active
                        ? "ring-2 ring-offset-1 ring-slate-400"
                        : "opacity-80 hover:opacity-100"
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${stage.dot}`} />
                    {stage.short}
                  </button>
                );
              })}
              {statusFromUrl ? (
                <button
                  type="button"
                  onClick={() => handleStatusFilter("")}
                  className="ml-1 text-[11px] text-[var(--aa-navy)] hover:underline"
                >
                  Clear stage
                </button>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-2 border-b border-slate-100 px-4 py-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative min-w-[12rem] max-w-md flex-1">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search invoice, customer…"
                value={searchInput}
                onChange={handleSearchChange}
                className="h-8 w-full rounded-md border border-slate-200 bg-white pl-8 pr-3 text-sm outline-none focus:border-[var(--aa-navy)] focus:ring-2 focus:ring-[var(--aa-accent)]/20"
                disabled={loading}
              />
            </div>
            <select
              value={createdByFromUrl}
              onChange={(e) => handleCreatedByChange(e.target.value)}
              title="Created by"
              aria-label="Created by"
              className="h-8 w-52 shrink-0 rounded-md border border-slate-200 bg-white px-2 text-sm outline-none focus:border-[var(--aa-navy)] focus:ring-2 focus:ring-[var(--aa-accent)]/20"
            >
              <option value="">All creators</option>
              {userOptions.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name || person.id}
                </option>
              ))}
              {createdByFromUrl &&
              !userOptions.some((person) => person.id === createdByFromUrl) ? (
                <option value={createdByFromUrl}>{createdByFromUrl}</option>
              ) : null}
            </select>
            <MemoDateRangeFilter
              dateRange={dateFilter.dateRange}
              dateFrom={dateFilter.dateFrom}
              dateTo={dateFilter.dateTo}
              onRangeChange={handleDateRangeChange}
              onFromChange={(value) =>
                applyDateFilter({
                  dateRange: "custom",
                  dateFrom: value,
                  dateTo: dateFilter.dateTo,
                })
              }
              onToChange={(value) =>
                applyDateFilter({
                  dateRange: "custom",
                  dateFrom: dateFilter.dateFrom,
                  dateTo: value,
                })
              }
            />
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-2"
                onClick={fetchInvoices}
                disabled={loading}
                title="Refresh invoices"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                />
              </Button>
            </div>
            {branches.length > 0 && (
              <div className="sm:w-56">
                <MultipleSelector
                  value={selectedBranchOptions}
                  onChange={handleBranchChange}
                  options={branchOptions}
                  placeholder="All Warehouses"
                  hidePlaceholderWhenSelected
                  disabled={loading}
                  className="bg-white"
                  emptyIndicator={
                    <p className="text-center text-sm text-gray-500">
                      No warehouses found
                    </p>
                  }
                />
              </div>
            )}
          </div>

          {loading ? (
            <div className="divide-y divide-slate-100">
              {[...Array(5)].map((_, index) => (
                <div key={index} className="grid grid-cols-6 gap-3 px-4 py-2.5">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <Skeleton key={i} className="h-4 w-full max-w-[120px]" />
                  ))}
                </div>
              ))}
            </div>
          ) : pageRows.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <FileText className="mx-auto mb-2 h-10 w-10 text-slate-200" />
              <h3 className="mb-1 text-sm font-semibold text-slate-700">
                No invoices found
              </h3>
              <p className="mb-3 text-sm text-slate-500">
                {searchFromUrl ||
                statusFromUrl ||
                paymentStatusFromUrl ||
                createdByFromUrl ||
                dateFilter.dateRange !== "all"
                  ? "Try adjusting your search, dates, user, or status filter"
                  : "Create your first invoice to get started"}
              </p>
              {!searchFromUrl &&
                !statusFromUrl &&
                !paymentStatusFromUrl &&
                dateFilter.dateRange === "all" && (
                <Button
                  onClick={() => navigate("/app/sales/sale?view=lines")}
                  className="mx-auto flex items-center gap-2 border-0 bg-[var(--aa-accent)] text-white hover:bg-[var(--aa-accent)]/90"
                >
                  <Plus className="h-4 w-4" />
                  Create Invoice
                </Button>
              )}
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full table-fixed border-collapse text-sm">
                  <colgroup>
                    <col className="w-[7.5rem]" />
                    <col className="w-[7.5rem]" />
                    <col />
                    <col className="w-[8.5rem]" />
                    <col className="w-[9.5rem]" />
                    <col className="w-[7rem]" />
                    <col className="w-[7rem]" />
                    <col className="w-[11rem]" />
                  </colgroup>
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/90 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="whitespace-nowrap px-3 py-2 font-semibold">
                        Invoice
                      </th>
                      <th className="whitespace-nowrap px-3 py-2 font-semibold">
                        Date
                      </th>
                      <th className="px-3 py-2 font-semibold">Customer</th>
                      <th className="whitespace-nowrap px-3 py-2 font-semibold">
                        Payment
                      </th>
                      <th className="whitespace-nowrap px-3 py-2 font-semibold">
                        Stage
                      </th>
                      <th className="whitespace-nowrap px-3 py-2 text-right font-semibold">
                        Amount
                      </th>
                      <th className="whitespace-nowrap px-3 py-2 text-right font-semibold">
                        Balance
                      </th>
                      <th className="whitespace-nowrap px-3 py-2 text-right font-semibold">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((item) => {
                      const meta = getWorkflowStatusMeta(
                        item.workflow_status,
                        item.workflow_payment_type,
                      );
                      const payMeta = paymentStatusMeta(item.payment_status);
                      const bg = meta.row || "bg-white";
                      const balanceDue =
                        item.amount_due != null
                          ? Number(item.amount_due)
                          : Number(item.amount || 0);
                      return (
                        <tr
                          key={item.invoice_id || item.invoice_ref}
                          className="border-b border-slate-100/80"
                        >
                          <td className={`px-3 py-2 align-middle ${bg}`}>
                            <Link
                              to={`/app/sales/invoice-preview?sale_code=${encodeURIComponent(item.invoice_ref || "")}&doc=invoice&reprint=1${item.ref_number ? `&customer_no=${encodeURIComponent(item.ref_number)}` : ""}`}
                              className="whitespace-nowrap font-mono text-[13px] font-semibold text-[var(--aa-navy)] hover:underline"
                            >
                              {item.invoice_ref || "—"}
                            </Link>
                          </td>
                          <td
                            className={`whitespace-nowrap px-3 py-2 align-middle tabular-nums text-[13px] text-slate-600 ${bg}`}
                          >
                            {item.transaction_date
                              ? moment(item.transaction_date).format(
                                  "DD MMM YYYY",
                                )
                              : "—"}
                          </td>
                          <td className={`px-3 py-2 align-middle ${bg}`}>
                            <div className="min-w-0">
                              <div
                                className="truncate text-[13px] font-medium leading-tight text-slate-800"
                                title={item.customerName || ""}
                              >
                                {item.customerName || "—"}
                              </div>
                              {item.ref_number ? (
                                <div className="mt-0.5 truncate font-mono text-[11px] leading-tight text-slate-400">
                                  {item.ref_number}
                                </div>
                              ) : null}
                            </div>
                          </td>
                          <td className={`px-3 py-2 align-middle ${bg}`}>
                            {item.payment_status ? (
                              <span
                                className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium ${payMeta.className}`}
                              >
                                {payMeta.label}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                          <td className={`overflow-hidden px-3 py-2 align-middle ${bg}`}>
                            {item.workflow_status ? (
                              <div className="flex w-full min-w-0 flex-col items-start gap-0.5 overflow-hidden">
                                <WorkflowStatusBadge
                                  status={item.workflow_status}
                                  paymentType={item.workflow_payment_type}
                                  compact
                                  className="w-full"
                                />
                                {statusMatchesProcessStage(
                                  item.workflow_status,
                                  "warehouse",
                                  item.workflow_payment_type,
                                ) &&
                                (item.warehouse_name ||
                                  item.warehouse_names?.length ||
                                  item.branch_name) ? (
                                  <span
                                    className="max-w-[10rem] truncate text-[10px] font-medium text-orange-800"
                                    title={
                                      item.warehouse_name ||
                                      (Array.isArray(item.warehouse_names)
                                        ? item.warehouse_names.join(", ")
                                        : "") ||
                                      item.branch_name
                                    }
                                  >
                                    {item.warehouse_name ||
                                      (Array.isArray(item.warehouse_names)
                                        ? item.warehouse_names.join(", ")
                                        : "") ||
                                      item.branch_name}
                                  </span>
                                ) : null}
                                {item.hold_overnight ? (
                                  <span className="text-[10px] font-medium text-red-600">
                                    Held
                                  </span>
                                ) : null}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                          <td
                            className={`overflow-hidden whitespace-nowrap px-3 py-2 align-middle text-right text-[13px] font-semibold tabular-nums text-slate-900 ${bg}`}
                          >
                            ₦{formatNumber1(item.amount || 0)}
                          </td>
                          <td
                            className={`overflow-hidden whitespace-nowrap px-3 py-2 align-middle text-right text-[13px] font-semibold tabular-nums ${bg} ${
                              balanceDue > 0.049
                                ? "text-rose-700"
                                : "text-emerald-700"
                            }`}
                          >
                            ₦{formatNumber1(balanceDue)}
                          </td>
                          <td className={`px-3 py-2 align-middle text-right ${bg}`}>
                            <div className="flex items-center justify-end gap-0.5">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  navigate(
                                    `/app/sales/invoice-preview?sale_code=${encodeURIComponent(item.invoice_ref || "")}&doc=invoice&reprint=1${item.ref_number ? `&customer_no=${encodeURIComponent(item.ref_number)}` : ""}`,
                                  )
                                }
                                className="h-7 w-7 p-0 text-slate-500 hover:bg-white/70 hover:text-[var(--aa-navy)]"
                                title="View invoice"
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  navigate(
                                    `/app/sales/invoice-preview?sale_code=${encodeURIComponent(item.invoice_ref || "")}&doc=invoice&reprint=1&download=pdf${item.ref_number ? `&customer_no=${encodeURIComponent(item.ref_number)}` : ""}`,
                                  )
                                }
                                className="h-7 w-7 p-0 text-slate-500 hover:bg-white/70 hover:text-[var(--aa-navy)]"
                                title="Download PDF"
                              >
                                <Download className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  navigate(
                                    `/app/sales/invoice-preview?sale_code=${encodeURIComponent(item.invoice_ref || "")}&doc=invoice&reprint=1&download=excel${item.ref_number ? `&customer_no=${encodeURIComponent(item.ref_number)}` : ""}`,
                                  )
                                }
                                className="h-7 w-7 p-0 text-slate-500 hover:bg-white/70 hover:text-emerald-700"
                                title="Download Excel"
                              >
                                <FileSpreadsheet className="h-4 w-4" />
                              </Button>
                              {GOODS_ISSUE_STATUSES.has(
                                String(item.workflow_status || ""),
                              ) ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    const receiptType = String(
                                      activeBusiness?.default_receipt_type || "pdf",
                                    )
                                      .trim()
                                      .toLowerCase();
                                    const params = new URLSearchParams({
                                      sale_code: item.invoice_ref || "",
                                      doc: "gin",
                                      print_all: "1",
                                      per_product: "1",
                                      auto_print: "1",
                                    });
                                    const thermal =
                                      receiptType === "terminal" ? "&thermal=1" : "";
                                    navigate(
                                      `/app/sales/invoice-preview?${params.toString()}${thermal}`,
                                    );
                                  }}
                                  className="h-7 w-7 p-0 text-slate-500 hover:bg-white/70 hover:text-[var(--aa-navy)]"
                                  title="Print goods issue note"
                                >
                                  <Printer className="h-4 w-4" />
                                </Button>
                              ) : null}
                              {item.workflow_status ? (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    navigate(
                                      `/app/sales/process?sale_code=${encodeURIComponent(
                                        item.invoice_ref || "",
                                      )}`,
                                    )
                                  }
                                  className="h-7 w-7 p-0 text-slate-500 hover:bg-white/70 hover:text-[var(--aa-navy)]"
                                  title="Open sales process"
                                >
                                  <GitBranch className="h-4 w-4" />
                                </Button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 bg-slate-50/40 px-4 py-2">
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <span>Rows</span>
                  <select
                    value={pageSizeFromUrl}
                    onChange={(e) =>
                      handlePageSizeChange(Number(e.target.value))
                    }
                    className="h-8 rounded-md border border-slate-200 bg-white px-2 text-sm"
                  >
                    {[10, 20, 30, 50].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="text-sm text-slate-600">
                  Page {pageFromUrl}
                  {statusFromUrl ? ` of ${pageCount}` : ""}
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 w-8 p-0"
                    disabled={pageFromUrl <= 1}
                    onClick={() => handlePageChange(pageFromUrl - 1)}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 w-8 p-0"
                    disabled={
                      statusFromUrl
                        ? pageFromUrl >= pageCount
                        : pageRows.length < pageSizeFromUrl
                    }
                    onClick={() => handlePageChange(pageFromUrl + 1)}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
