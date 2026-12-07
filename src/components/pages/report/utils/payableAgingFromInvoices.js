/**
 * AP aging buckets from outstanding purchase invoices.
 * "Current" = not yet past due (by due date) or no due date.
 */
import {
  daysPastDueToBucketKey,
  emptyAgingMap,
  agingBucketsFromPeriods,
  parseAgingPeriods,
} from "@/utils/agingPeriods";

export function payableAgingBucket(asAtStr, dueStr, fallbackStr, periods) {
  const asDay = parseDay(asAtStr);
  if (!asDay) return "current";

  const dueRaw = dueStr || fallbackStr || null;
  const dueDay = parseDay(dueRaw);
  if (!dueDay) return "current";

  const daysPastDue = Math.floor((asDay - dueDay) / 86400000);
  return daysPastDueToBucketKey(daysPastDue, periods);
}

function parseDay(isoLike) {
  if (!isoLike) return null;
  const s = String(isoLike).slice(0, 10);
  const t = new Date(`${s}T12:00:00`);
  return Number.isNaN(t.getTime()) ? null : t.getTime();
}

export function aggregateSupplierAgingFromInvoices(
  invoices,
  asAtDateStr,
  periods,
) {
  const cutoffs = parseAgingPeriods(periods);
  const { buckets } = agingBucketsFromPeriods(cutoffs);
  const empty = emptyAgingMap(cutoffs);
  const map = new Map();

  for (const inv of invoices || []) {
    const bal = Number(inv.amount_due ?? inv.balance_due ?? 0);
    if (!Number.isFinite(bal) || bal <= 0) continue;

    const supplierNo =
      String(inv.ref_number ?? inv.supplierNo ?? "").trim() || "—";
    const supplierName =
      String(inv.supplier_name ?? inv.supplierName ?? "").trim() || supplierNo;

    const bucket = payableAgingBucket(
      asAtDateStr,
      inv.due_date,
      inv.transaction_date,
      cutoffs,
    );

    if (!map.has(supplierNo)) {
      map.set(supplierNo, {
        supplierNo,
        supplierName,
        ...empty,
      });
    }
    const row = map.get(supplierNo);
    row[bucket] = (row[bucket] || 0) + bal;
  }

  const rows = Array.from(map.values())
    .map((r) => ({
      ...r,
      total: buckets.reduce((sum, b) => sum + (r[b.key] || 0), 0),
    }))
    .sort((a, b) =>
      String(a.supplierName).localeCompare(String(b.supplierName), undefined, {
        sensitivity: "base",
      }),
    );

  const totals = rows.reduce(
    (acc, r) => {
      const next = { ...acc, total: acc.total + r.total };
      for (const b of buckets) next[b.key] = (next[b.key] || 0) + (r[b.key] || 0);
      return next;
    },
    { ...empty, total: 0 },
  );

  return { rows, totals, buckets };
}
