/**
 * Customer-level AR aging buckets — table styling aligned with Debtors / receivable report.
 */
import {
  agingBucketsFromPeriods,
  agingBucketDateRangeLabel,
} from "@/utils/agingPeriods";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

function BucketHover({ range, children, className }) {
  if (!range) return <span className={className}>{children}</span>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={`cursor-help ${className || ""}`}>{children}</span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs text-center">
        {range}
      </TooltipContent>
    </Tooltip>
  );
}

export default function ReceivableAgingSummaryTable({
  rows,
  totals,
  formatCurrency,
  buckets,
  asAtDate,
}) {
  const cols =
    Array.isArray(buckets) && buckets.length
      ? buckets
      : agingBucketsFromPeriods().buckets;

  return (
    <TooltipProvider delayDuration={150}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-slate-600 text-white">
              <th className="text-left text-xs font-semibold px-3 py-2.5 border-b border-slate-500 uppercase tracking-wide">
                customer
              </th>
              {cols.map((bucket) => {
                const range = agingBucketDateRangeLabel(bucket, asAtDate);
                return (
                  <th
                    key={bucket.key}
                    className="text-right text-xs font-semibold px-3 py-2.5 border-b border-slate-500 uppercase tracking-wide"
                  >
                    <BucketHover range={range}>{bucket.label} (₦)</BucketHover>
                  </th>
                );
              })}
              <th className="text-right text-xs font-semibold px-3 py-2.5 border-b border-slate-500 uppercase tracking-wide">
                total (₦)
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.customerNo} className="border-b border-gray-200">
                <td className="px-3 py-2 text-gray-900">
                  <span className="font-medium block">{r.customerName}</span>
                  <span className="text-gray-500 text-xs">{r.customerNo}</span>
                </td>
                {cols.map((bucket) => {
                  const range = agingBucketDateRangeLabel(bucket, asAtDate);
                  return (
                    <td
                      key={bucket.key}
                      className="px-3 py-2 text-right border-r border-gray-100"
                    >
                      <BucketHover range={range}>
                        {formatCurrency(r[bucket.key])}
                      </BucketHover>
                    </td>
                  );
                })}
                <td className="px-3 py-2 text-right font-semibold">
                  {formatCurrency(r.total)}
                </td>
              </tr>
            ))}
            {rows.length > 0 && (
              <tr className="bg-gray-100 font-semibold border-t-2 border-b border-gray-400">
                <td className="px-3 py-2 text-sm">Totals</td>
                {cols.map((bucket) => {
                  const range = agingBucketDateRangeLabel(bucket, asAtDate);
                  return (
                    <td
                      key={bucket.key}
                      className="px-3 py-2 text-sm text-right"
                    >
                      <BucketHover range={range}>
                        {formatCurrency(totals[bucket.key])}
                      </BucketHover>
                    </td>
                  );
                })}
                <td className="px-3 py-2 text-sm text-right">
                  {formatCurrency(totals.total)}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </TooltipProvider>
  );
}
