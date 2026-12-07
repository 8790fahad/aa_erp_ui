import { Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_AGING_PERIODS,
  MAX_AGING_DAYS,
  MAX_AGING_PERIODS,
  MIN_AGING_PERIODS,
  normalizeAgingPeriods,
  previewAgingLabels,
} from "@/utils/agingPeriods";

export default function AgingPeriodsSettings({
  initialPeriods,
  saving = false,
  onSave,
  compact = false,
  title = "Aging periods",
  description = "Set how many days past due each overdue bucket covers. Current is always invoices that are not yet due.",
}) {
  const [draft, setDraft] = useState(() =>
    normalizeAgingPeriods(initialPeriods),
  );

  useEffect(() => {
    setDraft(normalizeAgingPeriods(initialPeriods));
  }, [initialPeriods]);

  const preview = useMemo(() => previewAgingLabels(draft), [draft]);
  const canAdd = draft.length < MAX_AGING_PERIODS;
  const canRemove = draft.length > MIN_AGING_PERIODS;

  const updateAt = (index, raw) => {
    const next = [...draft];
    next[index] = raw;
    setDraft(next);
  };

  const addPeriod = () => {
    if (!canAdd) return;
    const last = parseInt(draft[draft.length - 1], 10) || 90;
    setDraft([...draft, Math.min(MAX_AGING_DAYS, last + 30)]);
  };

  const removeAt = (index) => {
    if (!canRemove) return;
    setDraft(draft.filter((_, i) => i !== index));
  };

  const handleSave = () => {
    const periods = normalizeAgingPeriods(draft);
    setDraft(periods);
    onSave?.(periods);
  };

  const handleReset = () => {
    setDraft([...DEFAULT_AGING_PERIODS]);
  };

  return (
    <div className={compact ? "space-y-3" : "space-y-4"}>
      <div>
        <h4
          className={`font-semibold text-gray-900 ${compact ? "text-sm" : "text-base"}`}
        >
          {title}
        </h4>
        <p className="mt-1 text-xs text-gray-500">{description}</p>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between rounded-md border border-gray-100 bg-gray-50 px-3 py-2 text-sm">
          <span className="font-medium text-gray-700">Current</span>
          <span className="text-xs text-gray-500">Not yet due</span>
        </div>
        {draft.map((value, index) => (
          <div key={`${index}-${draft.length}`} className="flex items-center gap-2">
            <label className="w-16 flex-shrink-0 text-xs text-gray-500">
              Up to
            </label>
            <input
              type="number"
              min={1}
              max={MAX_AGING_DAYS}
              value={value}
              onChange={(event) => updateAt(index, event.target.value)}
              className="h-9 w-24 rounded-md border border-gray-300 px-2 text-sm tabular-nums"
            />
            <span className="text-xs text-gray-500">days past due</span>
            {canRemove && (
              <button
                type="button"
                onClick={() => removeAt(index)}
                className="ml-auto rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-red-500"
                aria-label="Remove period"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>

      {canAdd && (
        <button
          type="button"
          onClick={addPeriod}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#1a2d5e] hover:underline"
        >
          <Plus className="h-3.5 w-3.5" />
          Add period
        </button>
      )}

      <p className="rounded-md bg-slate-50 px-3 py-2 text-xs text-gray-600">
        Shows as: <span className="font-medium text-gray-800">{preview}</span>
      </p>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleReset}
          className="text-xs text-gray-500 hover:underline"
        >
          Reset to 30 / 60 / 90
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="rounded-md bg-[#1a2d5e] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
        >
          {saving ? "Saving…" : "Apply"}
        </button>
      </div>
    </div>
  );
}
