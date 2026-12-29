import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import moment from "moment";
import { toast } from "sonner";
import { Input } from "antd";
import {
  CreditCard,
  HandCoins,
  MoreVerticalIcon,
  Download,
  FileSpreadsheet,
  Pencil,
  Printer,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { _fetchApi, _postApi } from "@/redux/actions/api";
import { formatNumber1 } from "@/components/router/utilities";
import { formatExpensePaymentMode } from "@/utils/expensePaymentMode";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import ApplySupplierDeposit from "@/components/pages/payments/ApplySupplierDeposit";
import SupplierAdvancePaymentModal from "@/components/common/SupplierAdvancePaymentModal";
import { canSeeAllPayBills } from "@/lib/access";

function isUserCodeLabel(value) {
  return /^USER-\d+$/i.test(String(value || "").trim());
}

function todayDate() {
  return moment().format("YYYY-MM-DD");
}

function staffDisplayName(user) {
  const name = [user?.firstname, user?.lastname]
    .map((v) => String(v || "").trim())
    .filter(Boolean)
    .join(" ");
  if (name) return name;
  const username = String(user?.username || "").trim();
  if (username && !isUserCodeLabel(username)) return username;
  return "";
}

/**
 * Pay Bills — payment history list, matching Bill / app list layout.
 *
 * Actions:
 * - New Payment → pay unpaid vendor bills (excess becomes vendor advance)
 * - Make Advance → record a supplier prepaid advance
 * Apply Advance / unpaid payables live under Purchase → Advance and Payable.
 */
export default function PaymentsMade() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeBusiness, user } = useSelector((state) => state.auth);
  const facilityId = activeBusiness?.id;
  const canSeeAll = canSeeAllPayBills(user, activeBusiness);

  const [searchInput, setSearchInput] = useState("");
  const [modeFilter, setModeFilter] = useState(null);
  const [paidByFilter, setPaidByFilter] = useState("all");
  const [paymentDate, setPaymentDate] = useState(todayDate);
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState([]);
  const [payers, setPayers] = useState([]);
  const [staffById, setStaffById] = useState({});
  const [page, setPage] = useState(1);
  const [applyDepositOpen, setApplyDepositOpen] = useState(false);
  const [makeDepositOpen, setMakeDepositOpen] = useState(false);
  const [depositSupplier, setDepositSupplier] = useState(null);
  const pageSize = 20;

  const fetchList = useCallback(() => {
    if (!facilityId) return;
    setLoading(true);
    const params = new URLSearchParams({
      facilityId,
      limit: "500",
    });
    const userId = user?.id || user?.user_id;
    if (userId) params.set("userId", String(userId));
    if (canSeeAll) params.set("viewAll", "1");
    if (canSeeAll && paidByFilter && paidByFilter !== "all") {
      params.set("createdBy", String(paidByFilter));
    }
    if (paymentDate) params.set("date", paymentDate);

    _fetchApi(
      `/api/v1/get-supplier-advance-history?${params.toString()}`,
      (resp) => {
        setLoading(false);
        if (!resp?.success) {
          toast.error(resp?.message || "Failed to load payments");
          setRows([]);
          return;
        }
        setRows(Array.isArray(resp.results) ? resp.results : []);
        if (Array.isArray(resp.payers)) {
          setPayers(resp.payers);
        }
      },
      () => {
        setLoading(false);
        toast.error("Failed to load payments");
        setRows([]);
      },
    );
  }, [facilityId, user?.id, user?.user_id, canSeeAll, paidByFilter, paymentDate]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  useEffect(() => {
    if (!canSeeAll || !facilityId) {
      setStaffById({});
      return;
    }
    _fetchApi(
      `/api/v1/get-users-by-facility/${facilityId}`,
      (data) => {
        const map = {};
        for (const u of data?.results || []) {
          const name = staffDisplayName(u);
          if (!name) continue;
          for (const key of [u.id, u.user_id, u.username, u.code]) {
            const id = String(key || "").trim();
            if (id) map[id] = name;
          }
        }
        setStaffById(map);
      },
      () => {},
    );
  }, [canSeeAll, facilityId]);

  // Deep-link: /pay-bills?action=deposit|advance&supplierNo=…
  useEffect(() => {
    const action = String(searchParams.get("action") || "").toLowerCase();
    if (
      action === "deposit" ||
      action === "make-deposit" ||
      action === "advance" ||
      action === "make-advance"
    ) {
      const supplierNo = searchParams.get("supplierNo") || "";
      const supplierName = searchParams.get("supplierName") || "";
      setDepositSupplier(
        supplierNo
          ? {
              supplier_number: supplierNo,
              supplierNo,
              supplier_name: supplierName || supplierNo,
            }
          : null,
      );
      setMakeDepositOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("action");
      next.delete("supplierNo");
      next.delete("supplierName");
      setSearchParams(next, { replace: true });
      return;
    }
    if (
      action === "apply-deposit" ||
      action === "apply" ||
      action === "apply-advance"
    ) {
      setApplyDepositOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("action");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleSearchChange = (e) => {
    setSearchInput(e.target.value);
    setPage(1);
  };

  const handleModeFilter = (e) => {
    const value = e.target.value;
    setModeFilter(value === "all" ? null : value);
    setPage(1);
  };

  const handlePaidByFilter = (e) => {
    setPaidByFilter(e.target.value || "all");
    setPage(1);
  };

  const handlePaymentDate = (e) => {
    setPaymentDate(e.target.value || todayDate());
    setPage(1);
  };

  useEffect(() => {
    if (isUserCodeLabel(paidByFilter)) setPaidByFilter("all");
  }, [paidByFilter]);

  const payerOptions = useMemo(() => {
    const byName = new Map();
    const add = (id, name) => {
      const key = String(id || "").trim();
      const label = String(staffById[key] || name || "").trim();
      if (!key || !label || isUserCodeLabel(label)) return;
      const nk = label.toLowerCase();
      if (!byName.has(nk)) byName.set(nk, { id: key, name: label });
    };
    payers.forEach((p) => add(p.id, p.name));
    rows.forEach((r) => add(r.created_by, r.created_by_name));
    Object.entries(staffById).forEach(([id, name]) => add(id, name));
    return [...byName.values()].sort((a, b) =>
      String(a.name).localeCompare(String(b.name)),
    );
  }, [payers, rows, staffById]);

  const filteredRows = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return rows.filter((r) => {
      if (modeFilter) {
        const mode = String(r.mode_of_payment || "").toLowerCase();
        if (modeFilter === "cash+transfer") {
          if (
            mode !== "cash+transfer" &&
            mode !== "split" &&
            mode !== "cash_transfer"
          ) {
            return false;
          }
        } else if (mode !== modeFilter) {
          return false;
        }
      }
      if (!q) return true;
      const hay = [
        r.receipt_no,
        r.supplier_name,
        r.supplier_no,
        r.mode_of_payment,
        r.description,
        r.created_by_name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [rows, searchInput, modeFilter]);

  const paginatedData = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredRows.slice(start, start + pageSize);
  }, [filteredRows, page]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));

  const editPayment = (item) => {
    const receiptNo = String(item?.receipt_no || "").trim();
    if (!/^SAP[-_]/i.test(receiptNo)) {
      toast.message("This payment can't be edited", {
        description: "Only a Pay Bills payment (SAP-) can be edited.",
      });
      return;
    }
    const params = new URLSearchParams({
      receipt: receiptNo,
      supplierNo: item.supplier_no || "",
      supplierName: item.supplier_name || "",
    });
    navigate(`/app/payments/pay-bills/new?${params.toString()}`);
  };

  const deletePayment = (item) => {
    const receiptNo = String(item?.receipt_no || "").trim();
    if (!/^SAP[-_]/i.test(receiptNo)) {
      toast.message("This payment can't be deleted", {
        description: "Only a Pay Bills payment (SAP-) can be deleted.",
      });
      return;
    }
    const vendor = item.supplier_name || "this vendor";
    const amount = formatNumber1(item.amount || 0);
    if (
      !window.confirm(
        `Delete ${receiptNo} for ${vendor} (₦${amount})? The payment and its ledger will be removed. Any bill it paid will be unpaid again.`,
      )
    ) {
      return;
    }
    _postApi(
      "/api/v1/delete-supplier-payment",
      {
        facilityId,
        userId: user?.id || user?.user_id,
        receipt_no: receiptNo,
      },
      (resp) => {
        if (resp?.success) {
          toast.success(resp.message || `${receiptNo} deleted`);
          fetchList();
        } else {
          toast.error(resp?.error || resp?.message || "Delete failed");
        }
      },
      (err) => toast.error(err?.error || err?.message || "Delete failed"),
    );
  };

  const reverseGitRelated = (item) => {
    const receiptNo = String(item?.receipt_no || "").trim();
    const op = item?.operation;
    let url = "";
    let label = "entry";
    if (op === "git_move" || /^GIT[-_]/i.test(receiptNo)) {
      url = "/api/v1/reverse-supplier-git-move";
      label = "GIT move";
    } else if (op === "advance_apply" || /^SAD[-_]/i.test(receiptNo)) {
      url = "/api/v1/reverse-supplier-advance-application";
      label = "application";
    } else if (op === "git_write_off" || /^GWO[-_]/i.test(receiptNo)) {
      url = "/api/v1/reverse-supplier-git-write-off";
      label = "write-off";
    }
    if (!url) {
      toast.error("This row cannot be reversed");
      return;
    }
    if (
      !window.confirm(
        `Reverse ${label} ${receiptNo}? Compensating ledger entries will be posted.`,
      )
    ) {
      return;
    }
    _postApi(
      url,
      {
        facilityId,
        userId: user?.id || user?.user_id,
        reference_number: receiptNo,
      },
      (resp) => {
        if (resp?.success) {
          toast.success(resp.message || "Reversed");
          fetchList();
        } else {
          toast.error(resp?.error || resp?.message || "Reverse failed");
        }
      },
      (err) => toast.error(err?.error || err?.message || "Reverse failed"),
    );
  };

  const receiptUrl = (item, download) => {
    const ref = item.receipt_no || "";
    const extra = download ? `&download=${encodeURIComponent(download)}` : "";
    return `/app/purchase/supplier-payment-receipt?ref_number=${encodeURIComponent(
      ref,
    )}&pv_code=${encodeURIComponent(ref)}&supplier_no=${encodeURIComponent(
      item.supplier_no || "",
    )}${extra}`;
  };

  const openReceipt = (item) => {
    navigate(receiptUrl(item));
  };

  const fields = [
    {
      title: "Payment #",
      component: (item) => (
        <button
          type="button"
          className="text-sm font-medium text-[var(--aa-accent)] hover:underline"
          onClick={() => openReceipt(item)}
        >
          {item.receipt_no || "-"}
        </button>
      ),
    },
    {
      title: "Vendor",
      component: (item) => (
        <div>
          <div className="text-sm font-medium text-gray-900">
            {item.supplier_name || "-"}
          </div>
          <div className="text-xs text-gray-500">{item.supplier_no || ""}</div>
        </div>
      ),
    },
    {
      title: "Payment Date",
      component: (item) => (
        <span className="text-sm text-gray-700">
          {item.date ? moment(item.date).format("MM/DD/YYYY") : "-"}
        </span>
      ),
    },
    {
      title: "Mode of payment",
      component: (item) => (
        <span className="text-sm text-gray-700">
          {formatExpensePaymentMode(item.mode_of_payment)}
        </span>
      ),
    },
    {
      title: "Amount (₦)",
      component: (item) => (
        <span className="text-sm font-semibold text-gray-900">
          {formatNumber1(item.amount || 0)}
        </span>
      ),
    },
    ...(canSeeAll
      ? [
          {
            title: "Created by",
            component: (item) => {
              const rawId = String(item.created_by || "").trim();
              const label = String(
                staffById[rawId] || item.created_by_name || "",
              ).trim();
              const shown =
                label && !isUserCodeLabel(label)
                  ? label
                  : !isUserCodeLabel(rawId)
                    ? rawId
                    : label || "—";
              return (
                <span className="text-sm text-gray-700">{shown}</span>
              );
            },
          },
        ]
      : []),
    {
      title: "Action",
      component: (item) => (
        <div className="flex justify-start">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-8 text-slate-500 data-[state=open]:bg-slate-100"
              >
                <MoreVerticalIcon className="h-4 w-4" />
                <span className="sr-only">Open menu</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              {/^SAP[-_]/i.test(String(item.receipt_no || "")) ? (
                <DropdownMenuItem onClick={() => editPayment(item)}>
                  <Pencil className="mr-2 h-4 w-4" />
                  Edit
                </DropdownMenuItem>
              ) : null}
              {/^SAP[-_]/i.test(String(item.receipt_no || "")) ? (
                <DropdownMenuItem
                  className="text-red-600 focus:text-red-600"
                  onClick={() => deletePayment(item)}
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete
                </DropdownMenuItem>
              ) : null}
              {item.reversible ? (
                <DropdownMenuItem onClick={() => reverseGitRelated(item)}>
                  <RotateCcw className="mr-2 h-4 w-4" />
                  Reverse
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem onClick={() => openReceipt(item)}>
                <Printer className="mr-2 h-4 w-4" />
                View receipt
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate(receiptUrl(item, "pdf"))}>
                <Download className="mr-2 h-4 w-4" />
                Download PDF
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => navigate(receiptUrl(item, "excel"))}>
                <FileSpreadsheet className="mr-2 h-4 w-4" />
                Download Excel
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5 p-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <HandCoins className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Pay Bills</h1>
            <p className="text-sm text-muted-foreground">
              New Payment pays unpaid bills (any excess is kept as vendor
              advance). Apply Deposit puts an existing advance onto unpaid
              bills. Advance balances are on the{" "}
              <button
                type="button"
                className="font-medium text-[var(--aa-accent)] hover:underline"
                onClick={() =>
                  navigate("/app/reports/accounting-reports/advance-report")
                }
              >
                Advance Report
              </button>
              , and unpaid bills are on the{" "}
              <button
                type="button"
                className="font-medium text-[var(--aa-accent)] hover:underline"
                onClick={() =>
                  navigate("/app/reports/accounting-reports/creditors-report")
                }
              >
                Payables Report
              </button>
              .
              {filteredRows.length > 0 && (
                <span className="ml-2 inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                  {filteredRows.length} total
                </span>
              )}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-9"
            onClick={() => setApplyDepositOpen(true)}
          >
            Apply Deposit
          </Button>
          <Button
            variant="default"
            size="sm"
            className="flex h-9 items-center gap-2 bg-[var(--aa-navy)] shadow-none hover:bg-[var(--aa-navy-hover)]"
            onClick={() => navigate("/app/payments/pay-bills/new")}
          >
            <HandCoins className="h-4 w-4" />
            New Payment
          </Button>
        </div>
      </div>

      <div className="mb-3 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 w-full max-w-md overflow-hidden">
          <Input.Search
            placeholder="Search by payment #, vendor, or reference"
            value={searchInput}
            onChange={handleSearchChange}
            className="w-full"
            style={{ width: "100%" }}
          />
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-2 lg:justify-end">
            <input
              type="date"
              value={paymentDate}
              onChange={handlePaymentDate}
              className="h-9 shrink-0 rounded-md border border-slate-200 bg-white px-2 text-sm outline-none focus:border-[var(--aa-navy)] focus:ring-1 focus:ring-[var(--aa-accent)]"
              aria-label="Filter by payment date"
              title="Payment date"
            />
            {paymentDate !== todayDate() ? (
              <button
                type="button"
                onClick={() => {
                  setPaymentDate(todayDate());
                  setPage(1);
                }}
                className="text-xs text-[var(--aa-navy)] hover:underline"
              >
                Today
              </button>
            ) : null}
            <select
              value={modeFilter || "all"}
              onChange={handleModeFilter}
              className="h-9 min-w-[8rem] shrink-0 rounded-md border border-slate-200 bg-white px-2 text-sm outline-none focus:border-[var(--aa-navy)] focus:ring-1 focus:ring-[var(--aa-accent)]"
              aria-label="Filter by payment mode"
            >
              <option value="all">All modes</option>
              <option value="cash">Cash</option>
              <option value="bank">Bank</option>
              <option value="cheque">Cheque</option>
              <option value="cash+transfer">Cash + Transfer</option>
            </select>
            {canSeeAll ? (
              <select
                value={paidByFilter}
                onChange={handlePaidByFilter}
                className="h-9 min-w-[10rem] shrink-0 rounded-md border border-slate-200 bg-white px-2 text-sm outline-none focus:border-[var(--aa-navy)] focus:ring-1 focus:ring-[var(--aa-accent)]"
                aria-label="Filter by user who made the payment"
              >
                <option value="all">All users</option>
                {payerOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            ) : null}
        </div>
      </div>

      <div className="mt-3">
        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
          <table className="w-full">
            <thead className="border-b border-gray-200 bg-gray-50">
              <tr>
                {fields.map((field, idx) => (
                  <th
                    key={idx}
                    className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-gray-700"
                  >
                    {field.title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx} className="hover:bg-gray-50">
                    {fields.map((_, fieldIdx) => (
                      <td key={fieldIdx} className="px-4 py-3">
                        <Skeleton className="h-4 w-full" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={fields.length} className="px-4 py-8 text-center">
                    <div className="flex flex-col items-center justify-center gap-4">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100">
                        <CreditCard className="h-6 w-6 text-slate-400" />
                      </div>
                      <p className="text-lg text-gray-500">
                        {searchInput || modeFilter || paidByFilter !== "all"
                          ? "No payments found"
                          : `No payments on ${moment(paymentDate).format("MM/DD/YYYY")}`}
                      </p>
                      {!searchInput && !modeFilter && paidByFilter === "all" && (
                        <Button
                          variant="default"
                          size="sm"
                          className="flex items-center gap-2 bg-[var(--aa-navy)] shadow-none hover:bg-[var(--aa-navy-hover)]"
                          onClick={() => navigate("/app/payments/pay-bills/new")}
                        >
                          <HandCoins className="h-4 w-4" />
                          New Payment
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedData.map((item, idx) => (
                  <tr
                    key={item.entry_id || item.receipt_no || idx}
                    className="hover:bg-gray-50"
                  >
                    {fields.map((field, fieldIdx) => (
                      <td
                        key={fieldIdx}
                        className="px-4 py-3 text-sm text-gray-900"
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

        {!loading && filteredRows.length > pageSize && (
          <div className="mt-3 flex items-center justify-between text-sm text-gray-600">
            <span>
              Showing {(page - 1) * pageSize + 1}–
              {Math.min(page * pageSize, filteredRows.length)} of{" "}
              {filteredRows.length}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      <Sheet open={applyDepositOpen} onOpenChange={setApplyDepositOpen}>
        <SheetContent
          side="right"
          className="!inset-y-0 !right-0 !left-auto flex h-full w-full max-w-full flex-col gap-0 overflow-hidden border-l border-slate-200 p-0 data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:!max-w-xl md:!max-w-2xl lg:!max-w-3xl [&>button]:hidden"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Apply Advance</SheetTitle>
            <SheetDescription>
              Move advance to goods in transit and apply to unpaid bills
            </SheetDescription>
          </SheetHeader>
          {applyDepositOpen ? (
            <ApplySupplierDeposit
              asModal
              onCancel={() => setApplyDepositOpen(false)}
              onSuccess={() => {
                setApplyDepositOpen(false);
                fetchList();
              }}
            />
          ) : null}
        </SheetContent>
      </Sheet>

      <SupplierAdvancePaymentModal
        open={makeDepositOpen}
        onClose={() => {
          setMakeDepositOpen(false);
          setDepositSupplier(null);
        }}
        onSuccess={() => {
          setMakeDepositOpen(false);
          setDepositSupplier(null);
          fetchList();
        }}
        party={depositSupplier}
      />
    </div>
  );
}
