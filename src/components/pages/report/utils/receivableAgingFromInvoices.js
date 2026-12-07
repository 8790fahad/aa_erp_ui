/**
 * AR aging buckets from outstanding sales invoices (same source as Receive Payment / Previous Invoices).
 * "Current" = not yet past due (by due date) or no due date.
 */
import {
  daysPastDueToBucketKey,
  emptyAgingMap,
  agingBucketsFromPeriods,
  parseAgingPeriods,
} from "@/utils/agingPeriods";

export function invoiceAgingBucket(asAtStr, dueStr, fallbackStr, periods) {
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

/**
 * @param {Array<Record<string, unknown>>} invoices
 * @param {string} asAtDateStr - YYYY-MM-DD
 * @param {number[]} [periods]
 */
export function aggregateCustomerAgingFromInvoices(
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

    const customerNo =
      String(inv.ref_number ?? inv.customerNo ?? "").trim() || "—";
    const customerName =
      String(inv.customer_name ?? inv.customerName ?? "").trim() || customerNo;

    const bucket = invoiceAgingBucket(
      asAtDateStr,
      inv.due_date,
      inv.transaction_date,
      cutoffs,
    );

    if (!map.has(customerNo)) {
      map.set(customerNo, {
        customerNo,
        customerName,
        ...empty,
      });
    }
    const row = map.get(customerNo);
    row[bucket] = (row[bucket] || 0) + bal;
  }

  const rows = Array.from(map.values())
    .map((r) => ({
      ...r,
      total: buckets.reduce((sum, b) => sum + (r[b.key] || 0), 0),
    }))
    .sort((a, b) =>
      String(a.customerName).localeCompare(String(b.customerName), undefined, {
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
