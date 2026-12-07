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

function cutoffAt(draft, index) {
  const n = parseInt(draft[index], 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export default function AgingPeriodsSettings({
  initialPeriods,
  saving = false,
  onSave,
  compact = false,
  title = "Aging periods",
  description = "Set overdue day ranges (for example 1-7, 8-15). Current is always not yet due.",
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
  const lastCutoff = cutoffAt(draft, draft.length - 1);

  const updateTo = (index, raw) => {
    const next = [...draft];
    next[index] = raw;
    setDraft(next);
  };

  const updateFrom = (index, raw) => {
    if (index <= 0) return;
    const from = parseInt(raw, 10);
    const next = [...draft];
    if (!Number.isFinite(from) || from < 2) {
      next[index - 1] = raw;
      setDraft(next);
      return;
    }
    next[index - 1] = from - 1;
    setDraft(next);
  };

  const addPeriod = () => {
    if (!canAdd) return;
    const last = lastCutoff || 90;
    const prev = draft.length > 1 ? cutoffAt(draft, draft.length - 2) : 0;
    const step = Math.max(1, last - prev);
    setDraft([...draft, Math.min(MAX_AGING_DAYS, last + step)]);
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
        {draft.map((value, index) => {
          const from = index === 0 ? 1 : cutoffAt(draft, index - 1) + 1;
          return (
            <div
              key={`${index}-${draft.length}`}
              className="flex items-center gap-2"
            >
              <input
                type="number"
                min={index === 0 ? 1 : 2}
                max={MAX_AGING_DAYS}
                value={index === 0 ? 1 : from || ""}
                disabled={index === 0}
                onChange={(event) => updateFrom(index, event.target.value)}
                className="h-9 w-16 rounded-md border border-gray-300 px-2 text-sm tabular-nums disabled:bg-gray-50 disabled:text-gray-600"
                aria-label={`Range ${index + 1} start day`}
              />
              <span className="w-12 flex-shrink-0 text-xs text-gray-500">
                up to
              </span>
              <input
                type="number"
                min={1}
                max={MAX_AGING_DAYS}
                value={value}
                onChange={(event) => updateTo(index, event.target.value)}
                className="h-9 w-16 rounded-md border border-gray-300 px-2 text-sm tabular-nums"
                aria-label={`Range ${index + 1} end day`}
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
          );
        })}
        {lastCutoff > 0 && (
          <div className="flex items-center justify-between rounded-md border border-gray-100 bg-gray-50 px-3 py-2 text-sm">
            <span className="font-medium text-gray-700">{lastCutoff}+</span>
            <span className="text-xs text-gray-500">
              Older than {lastCutoff} days
            </span>
          </div>
        )}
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
          Reset to 1-30 / 31-60 / 61-90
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
