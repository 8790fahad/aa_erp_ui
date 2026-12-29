import { useEffect, useMemo, useState } from "react";
import { ArrowRightLeft, Loader2 } from "lucide-react";
import moment from "moment";
import { toast } from "sonner";
import { _fetchApi, _postApi } from "@/redux/actions/api";
import { formatNumber1 } from "@/components/router/utilities";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function memberLabel(row, showRetire = false) {
  if (!row) return "";
  const name = row.name || row.user_id;
  const role = row.role ? ` · ${row.role}` : "";
  const retire =
    showRetire && row.retire != null ? ` · ₦${formatNumber1(row.retire)}` : "";
  return `${name}${role}${retire}`;
}

function hasCashToRetire(row) {
  return Number(row?.retire) > 0.009;
}

function parseAmount(value) {
  return parseFloat(String(value || "").replace(/,/g, "")) || 0;
}

/** Journal-style amount input: 10000 → 10,000 (preserves typing decimals). */
function formatNumberWithCommas(value) {
  if (!value || value === "") return "";
  const numericValue = String(value).replace(/[^0-9.]/g, "");
  const endsWithDot = numericValue.endsWith(".");
  const parts = numericValue.split(".");
  const integerPart = parts[0] || "";
  const decimalPart = (parts[1] || "").slice(0, 2);
  const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  if (decimalPart) return `${formattedInteger}.${decimalPart}`;
  if (endsWithDot) return integerPart ? `${formattedInteger}.` : ".";
  return formattedInteger;
}

function sanitizeAmountInput(raw) {
  const value = String(raw ?? "");
  if (!value) return "";
  if (value.includes("-") || /[eE+]/.test(value)) return null;
  const stripped = value.replace(/,/g, "");
  if (!/^\d*\.?\d{0,2}$/.test(stripped)) return null;
  return formatNumberWithCommas(stripped);
}

export default function TillUserTransferDialog({
  open,
  onOpenChange,
  facilityId,
  user,
  onSuccess,
}) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [available, setAvailable] = useState(0);
  const [members, setMembers] = useState([]);
  const [history, setHistory] = useState([]);
  const [fromUserId, setFromUserId] = useState("");
  const [toUserId, setToUserId] = useState("");
  const [amount, setAmount] = useState("");
  const [remarks, setRemarks] = useState("");

  const userId = user?.id != null ? String(user.id) : "";
  const today = moment().format("YYYY-MM-DD");

  const loadContext = (senderId) => {
    if (!facilityId || !userId) return;
    setLoading(true);
    const params = new URLSearchParams({
      facilityId: String(facilityId),
      userId,
      from_user_id: String(senderId || userId),
      date: today,
    });
    _fetchApi(
      `/api/v1/cash-transfers/user-till?${params.toString()}`,
      (res) => {
        setLoading(false);
        if (!res?.success) {
          toast.error(res?.message || "Could not load cash transfer");
          return;
        }
        const list = res.results?.members || [];
        setMembers(list);
        setHistory(res.results?.history || []);
        const withCash = list.filter(hasCashToRetire);
        const requested = String(res.results?.from_user_id || senderId || userId);
        const selected =
          withCash.find((row) => String(row.user_id) === requested) ||
          withCash[0] ||
          null;
        setFromUserId(selected ? String(selected.user_id) : "");
        setAvailable(selected ? Number(selected.retire) || 0 : 0);
      },
      () => {
        setLoading(false);
        toast.error("Could not load cash transfer");
      },
    );
  };

  useEffect(() => {
    if (!open) return;
    setFromUserId(userId);
    setToUserId("");
    setAmount("");
    setRemarks("");
    loadContext(userId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, facilityId, userId]);

  const senders = useMemo(
    () => members.filter(hasCashToRetire),
    [members],
  );

  const recipients = useMemo(
    () => members.filter((row) => String(row.user_id) !== String(fromUserId)),
    [members, fromUserId],
  );

  const amountValue = parseAmount(amount);
  const amountIsValid =
    Number.isFinite(amountValue) &&
    amountValue > 0 &&
    amountValue - available <= 0.009;

  const selectedFrom = useMemo(
    () => members.find((row) => String(row.user_id) === String(fromUserId)),
    [members, fromUserId],
  );
  const selectedTo = useMemo(
    () => members.find((row) => String(row.user_id) === String(toUserId)),
    [members, toUserId],
  );

  const changeFromUser = (nextId) => {
    setFromUserId(nextId);
    setToUserId("");
    setAmount("");
    loadContext(nextId);
  };

  const submit = () => {
    const value = parseAmount(amount);
    if (!fromUserId) {
      toast.error("Select the user who is sending the cash");
      return;
    }
    if (!toUserId) {
      toast.error("Select the user who should receive the cash");
      return;
    }
    if (String(fromUserId) === String(toUserId)) {
      toast.error("Choose a different user to receive the cash");
      return;
    }
    if (!Number.isFinite(value) || value <= 0) {
      toast.error("Enter an amount greater than zero");
      return;
    }
    if (value - available > 0.009) {
      toast.error(`Amount exceeds cash to retire (₦${formatNumber1(available)})`);
      return;
    }
    setSaving(true);
    _postApi(
      "/api/v1/cash-transfers/user-till",
      {
        facilityId,
        from_user_id: fromUserId,
        to_user_id: toUserId,
        created_by: userId,
        amount: value,
        date: today,
        remarks: remarks.trim(),
      },
      (res) => {
        setSaving(false);
        toast.success(
          res?.message ||
            `Moved ₦${formatNumber1(value)} from ${selectedFrom?.name || "user"} to ${selectedTo?.name || "user"}`,
        );
        onOpenChange(false);
        onSuccess?.();
      },
      (err) => {
        setSaving(false);
        toast.error(err?.message || "Could not transfer cash");
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle>Cash transfer</DialogTitle>
          <DialogDescription>
            Move till cash from one user to another. This updates both tills and
            Collection Reconciliation. It does not post to the ledger.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-8 text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : (
          <div className="space-y-3">
            <label className="block text-sm font-medium text-slate-700">
              From user
              <Select
                value={fromUserId || undefined}
                onValueChange={changeFromUser}
                disabled={!senders.length}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue
                    placeholder={
                      senders.length
                        ? "Select sender"
                        : "No user has cash to retire"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {senders.map((row) => (
                    <SelectItem key={row.user_id} value={String(row.user_id)}>
                      {memberLabel(row, true)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>

            <div className="rounded-lg border border-slate-200 px-3 py-2">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Cash to retire
                {selectedFrom?.name ? ` · ${selectedFrom.name}` : ""}
              </p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-emerald-700">
                ₦{formatNumber1(available)}
              </p>
            </div>

            <label className="block text-sm font-medium text-slate-700">
              To user
              <Select
                value={toUserId || undefined}
                onValueChange={setToUserId}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Select receiver" />
                </SelectTrigger>
                <SelectContent>
                  {recipients.map((row) => (
                    <SelectItem key={row.user_id} value={String(row.user_id)}>
                      {memberLabel(row, false)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>

            <label className="block text-sm font-medium text-slate-700">
              Amount
              <input
                type="text"
                inputMode="decimal"
                value={amount}
                onChange={(e) => {
                  const next = sanitizeAmountInput(e.target.value);
                  if (next == null) return;
                  setAmount(next);
                }}
                onKeyDown={(e) => {
                  if (["-", "+", "e", "E"].includes(e.key)) e.preventDefault();
                }}
                onBlur={() => {
                  const value = parseAmount(amount);
                  if (value > 0) setAmount(formatNumber1(value));
                }}
                className="mt-1 h-10 w-full rounded-md border border-slate-200 px-3 text-sm outline-none focus:border-[var(--aa-accent)]"
                placeholder="0.00"
              />
            </label>

            <label className="block text-sm font-medium text-slate-700">
              Remarks
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border border-slate-200 px-3 text-sm outline-none focus:border-[var(--aa-accent)]"
                placeholder="Optional"
              />
            </label>

            {history.length ? (
              <div className="rounded-lg border border-slate-200">
                <p className="border-b border-slate-200 px-3 py-2 text-xs font-medium uppercase tracking-wide text-slate-500">
                  Today
                </p>
                <ul className="max-h-40 overflow-y-auto">
                  {history.map((row) => (
                    <li
                      key={row.transfer_id}
                      className="flex items-start justify-between gap-2 px-3 py-2 text-sm"
                    >
                      <div>
                        <p className="font-medium text-slate-800">
                          {row.from_user_name} → {row.to_user_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {row.transfer_id}
                        </p>
                      </div>
                      <p className="tabular-nums text-slate-700">
                        ₦{formatNumber1(row.amount)}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )}

        <DialogFooter className="gap-2 sm:justify-end">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={
              saving ||
              loading ||
              !fromUserId ||
              !toUserId ||
              available <= 0.009 ||
              !amountIsValid
            }
            onClick={submit}
            className="inline-flex items-center gap-2 rounded-md bg-[var(--aa-navy)] px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowRightLeft className="h-4 w-4" />
            )}
            {saving ? "Transferring…" : "Transfer"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
