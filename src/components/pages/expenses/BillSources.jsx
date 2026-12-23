import { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { useSelector } from "react-redux";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  HandCoins,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Wallet,
  Search,
  ScrollText,
  Download,
  FileSpreadsheet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { _fetchApi, _postApi } from "@/redux/actions/api";
import CreateImprestDrawer from "@/components/common/CreateImprestDrawer";
import moment from "moment";
import { formatNumber1 } from "@/components/router/utilities";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { formatExpensePaymentMode } from "@/utils/expensePaymentMode";
import {
  getUserFunctionalities,
  allowedBillCreateTypes,
  allowedBillFilterOptions,
  allowedBillTypes,
  resolveBillFetchType,
} from "@/lib/access";
import {
  MemoDateRangeFilter,
  inferDateRange,
  resolvePresetRange,
  writeDateRangeParams,
} from "@/components/pages/account/memoDateFilter";

const STATUS_ALL = "all";
const STATUS_PAID = "paid";
const STATUS_UNPAID = "unpaid";
const STATUS_PARTIALLY_PAID = "partially_paid";
const TYPE_ALL = "all";
const TYPE_INVENTORY = "inventory";
const TYPE_EXPENSE = "expense";
const PAGE_SIZE_OPTIONS = [10, 20, 30, 50];

function isExpenseBill(item) {
  const ref = String(item?.invoice_ref || "");
  const kind = String(item?.bill_type || "").toLowerCase();
  return (
    kind === "expense" ||
    ref.startsWith("EP-") ||
    ref.startsWith("DE/")
  );
}

const primaryBtn =
  "border-0 bg-[var(--aa-navy)] text-white hover:bg-[var(--aa-navy)]/90 shadow-none";
const searchClass =
  "h-9 w-full rounded-md border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-[var(--aa-navy)] focus:ring-2 focus:ring-[var(--aa-accent)]/20";
const tableHeadClass =
  "border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500";
const selectTriggerClass =
  "h-9 w-full min-w-[11rem] border-slate-200 bg-white text-sm focus:border-[var(--aa-navy)] focus:ring-2 focus:ring-[var(--aa-accent)]/20";

export default function BillSources() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeBusiness = useSelector((state) => state.auth.activeBusiness);
  const user = useSelector((state) => state.auth.user);
  const [bills, setBills] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [imprestOpen, setImprestOpen] = useState(false);
  const [createBillOpen, setCreateBillOpen] = useState(false);
  const [expenseList, setExpenseList] = useState([]);
  const searchFromUrl = searchParams.get("search") || "";
  const pageFromUrl = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
  const rawPageSize = parseInt(searchParams.get("pageSize") || "10", 10);
  const pageSizeFromUrl = PAGE_SIZE_OPTIONS.includes(rawPageSize)
    ? rawPageSize
    : 10;
  const statusFromUrl = searchParams.get("status") || STATUS_ALL;
  const typeFromUrl = searchParams.get("billType") || TYPE_ALL;
  const dateFilter = useMemo(
    () =>
      inferDateRange(
        searchParams.get("dateRange"),
        searchParams.get("fromDate"),
        searchParams.get("toDate"),
      ),
    [searchParams],
  );
  const [searchInput, setSearchInput] = useState(searchFromUrl);
  const searchDebounceRef = useRef(null);

  const functionalities = getUserFunctionalities(user, activeBusiness);
  const createTypes = allowedBillCreateTypes(functionalities);
  const filterOptions = allowedBillFilterOptions(functionalities);
  const viewTypes = allowedBillTypes(functionalities);
  const canFilterAll = filterOptions.includes("all");
  const listTypes = canFilterAll && viewTypes.length > 1
    ? ["inventory", "expense"]
    : viewTypes;
  const canFilterInventory =
    filterOptions.includes("inventory") && listTypes.includes("inventory");
  const canFilterExpense =
    filterOptions.includes("expense") && listTypes.includes("expense");
  const canCreateInventory = createTypes.includes("inventory");
  const canCreateExpense = createTypes.includes("expense");
  const showTypeFilter = listTypes.length > 1 && filterOptions.length > 0;
  const canCreateBill = canCreateInventory || canCreateExpense;

  const effectiveBillType = resolveBillFetchType(functionalities, typeFromUrl);

  const visibleBills = useMemo(() => {
    if (listTypes.includes("inventory") && listTypes.includes("expense")) {
      return bills;
    }
    if (listTypes.length === 1 && listTypes[0] === "expense") {
      return bills.filter(isExpenseBill);
    }
    if (listTypes.length === 1 && listTypes[0] === "inventory") {
      return bills.filter((item) => !isExpenseBill(item));
    }
    return bills;
  }, [bills, listTypes]);

  const pageSize = pageSizeFromUrl;

  useEffect(() => {
    setSearchInput(searchFromUrl);
  }, [searchFromUrl]);

  const getSupplierBills = useCallback(() => {
    if (!activeBusiness?.id) return;

    setLoading(true);
    const params = new URLSearchParams({
      facilityId: String(activeBusiness.id),
      page: String(pageFromUrl),
      limit: String(pageSizeFromUrl),
    });
    if (searchFromUrl.trim()) {
      params.set("search", searchFromUrl.trim());
    }
    if (statusFromUrl && statusFromUrl !== STATUS_ALL) {
      params.set("status", statusFromUrl);
    }
    if (effectiveBillType && effectiveBillType !== TYPE_ALL) {
      params.set("billType", effectiveBillType);
    }
    if (dateFilter.dateRange !== "all") {
      if (dateFilter.dateFrom) params.set("fromDate", dateFilter.dateFrom);
      if (dateFilter.dateTo) params.set("toDate", dateFilter.dateTo);
    }
    _fetchApi(
      `/api/supplier/bills?${params.toString()}`,
      (resp) => {
        if (resp.success) {
          setBills(resp.data || []);
          setTotalCount(Number(resp.pagination?.total) || 0);
        } else {
          console.error("Failed to load supplier bills");
          setBills([]);
          setTotalCount(0);
        }
        setLoading(false);
      },
      (err) => {
        console.error("Error fetching supplier bills:", err);
        setBills([]);
        setTotalCount(0);
        setLoading(false);
      }
    );
  }, [
    activeBusiness?.id,
    pageFromUrl,
    pageSizeFromUrl,
    searchFromUrl,
    statusFromUrl,
    effectiveBillType,
    dateFilter.dateRange,
    dateFilter.dateFrom,
    dateFilter.dateTo,
  ]);

  useEffect(() => {
    getSupplierBills();
  }, [getSupplierBills]);

  const loadExpenseListForImprest = useCallback(() => {
    if (!activeBusiness?.id) return;
    _postApi(
      `/inventory/product-list?query_type=select_administrative_expenses`,
      { facilityId: activeBusiness.id },
      (resp) => {
        if (resp.success) {
          setExpenseList(
            (resp.results || []).map((item) => ({
              name: item.description,
              code: item.head,
              chart_code: item.subhead,
              account_type: item.account_type || "",
            }))
          );
        }
      },
      () => {}
    );
  }, [activeBusiness?.id]);

  useEffect(() => {
    loadExpenseListForImprest();
  }, [loadExpenseListForImprest]);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize) || 1);
  const safePage = Math.min(pageFromUrl, totalPages);
  const showingFrom = totalCount === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const showingTo = Math.min(safePage * pageSize, totalCount);

  const updateUrl = useCallback(
    (updates) => {
      const next = new URLSearchParams(searchParams);
      if (updates.search !== undefined) {
        if (updates.search) next.set("search", updates.search);
        else next.delete("search");
      }
      if (updates.page !== undefined) next.set("page", String(updates.page));
      if (updates.pageSize !== undefined) next.set("pageSize", String(updates.pageSize));
      if (updates.status !== undefined) {
        if (updates.status && updates.status !== STATUS_ALL) next.set("status", updates.status);
        else next.delete("status");
      }
      if (updates.billType !== undefined) {
        if (updates.billType && updates.billType !== TYPE_ALL) {
          next.set("billType", updates.billType);
        } else next.delete("billType");
      }
      if (
        updates.dateRange !== undefined ||
        updates.fromDate !== undefined ||
        updates.toDate !== undefined
      ) {
        const current = inferDateRange(
          searchParams.get("dateRange"),
          searchParams.get("fromDate"),
          searchParams.get("toDate"),
        );
        writeDateRangeParams(next, {
          dateRange:
            updates.dateRange !== undefined ? updates.dateRange : current.dateRange,
          dateFrom:
            updates.fromDate !== undefined ? updates.fromDate : current.dateFrom,
          dateTo: updates.toDate !== undefined ? updates.toDate : current.dateTo,
        });
      }
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  useEffect(() => {
    if (pageFromUrl > totalPages) {
      updateUrl({ page: totalPages });
    }
  }, [pageFromUrl, totalPages, updateUrl]);

  const handleSearchChange = (e) => {
    const value = e.target.value;
    setSearchInput(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      updateUrl({ search: value.trim(), page: 1 });
      searchDebounceRef.current = null;
    }, 400);
  };

  const handleStatusFilter = (status) => {
    const param = status === null ? STATUS_ALL : status;
    updateUrl({ status: param, page: 1 });
  };

  const handleTypeFilter = (billType) => {
    updateUrl({ billType: billType || TYPE_ALL, page: 1 });
  };

  const handleDateRangeChange = (value) => {
    const next = resolvePresetRange(value, dateFilter);
    updateUrl({
      dateRange: value,
      fromDate: value === "custom" ? dateFilter.dateFrom : next.dateFrom,
      toDate: value === "custom" ? dateFilter.dateTo : next.dateTo,
      page: 1,
    });
  };

  const handlePageChange = (newPageIndex) => {
    updateUrl({ page: newPageIndex + 1 });
  };

  const handlePageSizeChange = (size) => {
    updateUrl({ pageSize: size, page: 1 });
  };

  const fields = [
    {
      title: "Invoice Ref.",
      custom: true,
      className: "text-center",
      component: (item) => (
        <button
          type="button"
          onClick={() => {
            const ref = String(item.invoice_ref || "");
            const isOperating =
              ref.startsWith("EP-") ||
              ref.startsWith("DE/") ||
              (item.bill_type || "").toLowerCase().includes("expense") ||
              (item.description || "").toLowerCase().includes("operating");
            navigate(
              isOperating
                ? `/app/expenses/billing/operating-expense-bill-pdf?invoice_ref=${item.invoice_ref}`
                : `/app/expenses/billing/product-supplier-bill-pdf?invoice_ref=${item.invoice_ref}`,
            );
          }}
          className="font-medium text-[var(--aa-navy)] hover:underline"
        >
          {item.invoice_ref || "N/A"}
        </button>
      ),
    },
    {
      title: "Type",
      custom: true,
      component: (item) => {
        const expense = isExpenseBill(item);
        return (
          <Badge
            variant="outline"
            className={
              expense
                ? "border-emerald-200 bg-emerald-50 font-medium text-emerald-800"
                : "border-sky-200 bg-sky-50 font-medium text-sky-800"
            }
          >
            {expense ? "Expenses" : "Inventory"}
          </Badge>
        );
      },
    },
    {
      title: "Supplier",
      custom: true,
      component: (item) => (
        <span className="font-medium text-slate-800">
          {item.supplier_name || "N/A"}
        </span>
      ),
    },
    {
      title: "Supplier ID",
      custom: true,
      component: (item) => (
        <span className="font-mono text-sm text-slate-600">
          {item.ref_number || "—"}
        </span>
      ),
    },
    {
      title: "Bill date",
      custom: true,
      component: (item) => (
        <span className="text-slate-700">
          {item.transaction_date
            ? moment(item.transaction_date).format("DD MMM YYYY")
            : "N/A"}
        </span>
      ),
    },
    {
      title: "Due date",
      custom: true,
      component: (item) => (
        <span className="text-slate-700">
          {item.due_date ? moment(item.due_date).format("DD MMM YYYY") : "N/A"}
        </span>
      ),
    },
    {
      title: "Bill amount (₦)",
      custom: true,
      component: (item) => (
        <span className="font-semibold tabular-nums text-slate-900">
          ₦{formatNumber1(item.amount || 0)}
        </span>
      ),
    },
    {
      title: "Mode of payment",
      custom: true,
      component: (item) => (
        <span className="text-slate-700">
          {formatExpensePaymentMode(item.mode_of_payment)}
        </span>
      ),
    },
    {
      title: "Status",
      custom: true,
      component: (item) => {
        const statusRaw = item.status || "";
        const statusNormalized = statusRaw.toLowerCase().replace(/\s+/g, "_");

        const statusConfig = {
          paid: {
            label: "Paid",
            className:
              "border-emerald-200 bg-emerald-50 text-emerald-800",
          },
          unpaid: {
            label: "Unpaid",
            className: "border-rose-200 bg-rose-50 text-rose-800",
          },
          partially_paid: {
            label: "Partially Paid",
            className: "border-amber-200 bg-amber-50 text-amber-800",
          },
        };

        const config = statusConfig[statusNormalized] || statusConfig.unpaid;

        return (
          <Badge
            variant="outline"
            className={`${config.className} font-medium`}
          >
            {config.label}
          </Badge>
        );
      },
    },
    {
      title: "Download",
      custom: true,
      component: (item) => {
        const isOperating = isExpenseBill(item);
        const base = isOperating
          ? `/app/expenses/billing/operating-expense-bill-pdf?invoice_ref=${encodeURIComponent(item.invoice_ref || "")}`
          : `/app/expenses/billing/product-supplier-bill-pdf?invoice_ref=${encodeURIComponent(item.invoice_ref || "")}`;
        return (
          <div className="flex items-center gap-1">
            <button
              type="button"
              title="Download PDF"
              onClick={() => navigate(`${base}&download=pdf`)}
              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-[var(--aa-navy)]"
            >
              <Download className="h-4 w-4" />
            </button>
            <button
              type="button"
              title="Download Excel"
              onClick={() => navigate(`${base}&download=excel`)}
              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-emerald-700"
            >
              <FileSpreadsheet className="h-4 w-4" />
            </button>
          </div>
        );
      },
    },
  ];

  const openBillType = (path) => {
    setCreateBillOpen(false);
    navigate(path);
  };

  const handleCreateBill = () => {
    if (canCreateInventory && !canCreateExpense) {
      navigate("/app/expenses/billing/product-supplier-bill");
      return;
    }
    if (canCreateExpense && !canCreateInventory) {
      navigate("/app/expenses/billing/operating-expense-bill");
      return;
    }
    if (canCreateInventory && canCreateExpense) {
      setCreateBillOpen(true);
    }
  };

  const createBillButton = canCreateBill ? (
    <Button
      type="button"
      variant="default"
      size="sm"
      className={`flex h-9 items-center gap-2 ${primaryBtn}`}
      onClick={handleCreateBill}
    >
      <HandCoins className="h-4 w-4" />
      Create Bill
    </Button>
  ) : null;

  return (
    <div className="min-h-[70vh] px-3 py-4 sm:px-4 lg:px-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight text-slate-900">
            <ScrollText className="h-5 w-5 text-[var(--aa-navy)]" />
            {statusFromUrl && statusFromUrl !== STATUS_ALL
              ? "Bill Payments"
              : "Bill"}
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {statusFromUrl && statusFromUrl !== STATUS_ALL
              ? "View paid, partially paid, and unpaid bills"
              : "Manage your billing expense"}
          </p>
        </div>
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            placeholder="Search by supplier name, invoice ref, or description"
            value={searchInput}
            onChange={handleSearchChange}
            className={searchClass}
          />
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
          <MemoDateRangeFilter
            dateRange={dateFilter.dateRange}
            dateFrom={dateFilter.dateFrom}
            dateTo={dateFilter.dateTo}
            onRangeChange={handleDateRangeChange}
            onFromChange={(value) =>
              updateUrl({
                dateRange: "custom",
                fromDate: value,
                toDate: dateFilter.dateTo,
                page: 1,
              })
            }
            onToChange={(value) =>
              updateUrl({
                dateRange: "custom",
                fromDate: dateFilter.dateFrom,
                toDate: value,
                page: 1,
              })
            }
          />
          {showTypeFilter ? (
            <div className="w-full sm:w-[12rem] lg:w-[11rem]">
              <Select
                value={
                  (effectiveBillType === TYPE_ALL && canFilterAll) ||
                  (effectiveBillType === TYPE_INVENTORY && canFilterInventory) ||
                  (effectiveBillType === TYPE_EXPENSE && canFilterExpense)
                    ? effectiveBillType
                    : undefined
                }
                onValueChange={(value) => handleTypeFilter(value)}
              >
                <SelectTrigger className={selectTriggerClass}>
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  {canFilterAll ? (
                    <SelectItem value={TYPE_ALL}>All</SelectItem>
                  ) : null}
                  {canFilterInventory ? (
                    <SelectItem value={TYPE_INVENTORY}>Inventory</SelectItem>
                  ) : null}
                  {canFilterExpense ? (
                    <SelectItem value={TYPE_EXPENSE}>Expenses</SelectItem>
                  ) : null}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          <div className="w-full sm:w-[12rem] lg:w-[11rem]">
            <Select
              value={statusFromUrl || STATUS_ALL}
              onValueChange={(value) =>
                handleStatusFilter(value === STATUS_ALL ? null : value)
              }
            >
              <SelectTrigger className={selectTriggerClass}>
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={STATUS_ALL}>All</SelectItem>
                <SelectItem value={STATUS_PAID}>Paid</SelectItem>
                <SelectItem value={STATUS_PARTIALLY_PAID}>
                  Partially Paid
                </SelectItem>
                <SelectItem value={STATUS_UNPAID}>Unpaid</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 gap-2 border-slate-200 text-[var(--aa-navy)] hover:bg-[var(--aa-sidebar-active)]"
            onClick={() => setImprestOpen(true)}
          >
            <Wallet className="h-4 w-4 shrink-0" />
            Create Imprest
          </Button>
          {createBillButton}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                {fields.map((field, idx) => (
                  <th key={idx} className={tableHeadClass}>
                    {field.title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx}>
                    {fields.map((_, fieldIdx) => (
                      <td key={fieldIdx} className="px-4 py-3">
                        <Skeleton className="h-4 w-full" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : visibleBills.length === 0 ? (
                <tr>
                  <td colSpan={fields.length} className="px-4 py-12 text-center">
                    <div className="flex flex-col items-center justify-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--aa-sidebar-active)] text-[var(--aa-navy)]">
                        <ScrollText className="h-5 w-5" />
                      </div>
                      <p className="text-sm font-medium text-slate-700">
                        No bills found
                      </p>
                      <p className="text-xs text-slate-500">
                        {canCreateBill
                          ? "Create a bill to get started"
                          : "No bills match the current filters"}
                      </p>
                      {createBillButton}
                    </div>
                  </td>
                </tr>
              ) : (
                visibleBills.map((item) => (
                  <tr
                    key={item.invoice_id}
                    className="transition-colors hover:bg-slate-50/80"
                  >
                    {fields.map((field, idx) => (
                      <td
                        key={idx}
                        className="px-4 py-3 text-sm text-slate-800"
                      >
                        {field.component
                          ? field.component(item)
                          : item[field.value]}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/40 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            Showing{" "}
            <span className="font-medium text-slate-700">
              {showingFrom}–{showingTo}
            </span>{" "}
            of{" "}
            <span className="font-medium text-slate-700">{totalCount}</span>
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500">Rows</span>
              <Select
                value={String(pageSize)}
                onValueChange={(value) => handlePageSizeChange(Number(value))}
              >
                <SelectTrigger className="h-8 w-[72px] border-slate-200 bg-white text-xs shadow-none">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAGE_SIZE_OPTIONS.map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-8 border-slate-200 p-0"
                disabled={safePage <= 1 || loading}
                onClick={() => handlePageChange(0)}
              >
                <span className="sr-only">Go to first page</span>
                <ChevronsLeft className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-8 border-slate-200 p-0"
                disabled={safePage <= 1 || loading}
                onClick={() => handlePageChange(Math.max(0, safePage - 2))}
              >
                <span className="sr-only">Go to previous page</span>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="min-w-[4.5rem] text-center text-xs text-slate-600">
                {safePage} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-8 border-slate-200 p-0"
                disabled={safePage >= totalPages || loading}
                onClick={() =>
                  handlePageChange(Math.min(totalPages - 1, safePage))
                }
              >
                <span className="sr-only">Go to next page</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 w-8 border-slate-200 p-0"
                disabled={safePage >= totalPages || loading}
                onClick={() => handlePageChange(totalPages - 1)}
              >
                <span className="sr-only">Go to last page</span>
                <ChevronsRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <Dialog open={createBillOpen} onOpenChange={setCreateBillOpen}>
        <DialogContent className="max-w-md gap-0 border-slate-200 p-0 sm:rounded-lg">
          <DialogHeader className="space-y-1 px-5 pb-0 pt-5 pr-12 text-left">
            <DialogTitle className="text-base font-semibold text-slate-900">
              Which bill are you creating?
            </DialogTitle>
            <DialogDescription className="text-sm text-slate-500">
              Select the bill type to continue.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 px-5 py-4">
            {canCreateInventory ? (
              <button
                type="button"
                onClick={() =>
                  openBillType("/app/expenses/billing/product-supplier-bill")
                }
                className="w-full rounded-md border-0 bg-[var(--aa-navy)] px-4 py-3 text-left text-white transition-colors hover:bg-[var(--aa-navy)]/90"
              >
                <span className="block text-sm font-semibold">
                  Inventory Bill
                </span>
                <span className="mt-0.5 block text-xs font-normal text-white/75">
                  Product / supplier stock purchase bill
                </span>
              </button>
            ) : null}
            {canCreateExpense ? (
              <button
                type="button"
                onClick={() =>
                  openBillType("/app/expenses/billing/operating-expense-bill")
                }
                className="w-full rounded-md border-0 bg-emerald-600 px-4 py-3 text-left text-white transition-colors hover:bg-emerald-700"
              >
                <span className="block text-sm font-semibold">Expense Bill</span>
                <span className="mt-0.5 block text-xs font-normal text-white/75">
                  Operating expense bill
                </span>
              </button>
            ) : null}
          </div>
          <div className="flex justify-end border-t border-slate-100 px-5 py-3">
            <button
              type="button"
              onClick={() => setCreateBillOpen(false)}
              className="text-sm font-medium text-[var(--aa-navy)] hover:underline"
            >
              Cancel
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <CreateImprestDrawer
        open={imprestOpen}
        onOpenChange={setImprestOpen}
        expenseList={expenseList}
        facilityId={activeBusiness?.id}
        user={user}
      />
    </div>
  );
}
