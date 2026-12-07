export const DEFAULT_AGING_PERIODS = [30, 60, 90];
export const MIN_AGING_PERIODS = 1;
export const MAX_AGING_PERIODS = 5;
export const MAX_AGING_DAYS = 3650;

export function normalizeAgingPeriods(input) {
  const nums = (Array.isArray(input) ? input : DEFAULT_AGING_PERIODS)
    .map((n) => parseInt(n, 10))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= MAX_AGING_DAYS);
  const unique = [...new Set(nums)].sort((a, b) => a - b);
  if (!unique.length) return [...DEFAULT_AGING_PERIODS];
  return unique.slice(0, MAX_AGING_PERIODS);
}

function coerceAgingValue(raw) {
  let value = raw;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    try {
      value = JSON.parse(trimmed);
    } catch {
      return trimmed.includes(",") ? trimmed.split(",") : [trimmed];
    }
  }
  return value;
}

export function parseAgingConfig(raw) {
  const value = coerceAgingValue(raw);
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const shared = value.receivable || value.payable || value.aging;
    return {
      receivable: normalizeAgingPeriods(value.receivable || shared),
      payable: normalizeAgingPeriods(value.payable || shared),
    };
  }
  const periods = normalizeAgingPeriods(value);
  return { receivable: [...periods], payable: [...periods] };
}

export function stringifyAgingConfig(config) {
  const parsed = parseAgingConfig(config);
  return JSON.stringify({
    receivable: parsed.receivable,
    payable: parsed.payable,
  });
}

export function parseAgingPeriods(raw, kind = "receivable") {
  const config = parseAgingConfig(raw);
  return kind === "payable" ? config.payable : config.receivable;
}

export function agingBucketsFromPeriods(periods) {
  const cutoffs = normalizeAgingPeriods(periods);
  const buckets = [
    { key: "current", label: "Current", minDays: null, maxDays: 0 },
  ];
  let prev = 0;
  for (const max of cutoffs) {
    const min = prev + 1;
    buckets.push({
      key: `${min}_${max}`,
      label: `${min}–${max}`,
      minDays: min,
      maxDays: max,
    });
    prev = max;
  }
  buckets.push({
    key: `${prev}_plus`,
    label: `${prev}+`,
    minDays: prev + 1,
    maxDays: null,
  });
  return { cutoffs, buckets };
}

export function emptyAgingMap(periods) {
  const { buckets } = agingBucketsFromPeriods(periods);
  const out = {};
  for (const bucket of buckets) out[bucket.key] = 0;
  return out;
}

export function daysPastDueToBucketKey(daysPastDue, periods) {
  if (!Number.isFinite(daysPastDue) || daysPastDue <= 0) return "current";
  const { buckets } = agingBucketsFromPeriods(periods);
  for (const bucket of buckets) {
    if (bucket.key === "current") continue;
    if (bucket.maxDays == null) {
      if (daysPastDue >= bucket.minDays) return bucket.key;
    } else if (
      daysPastDue >= bucket.minDays &&
      daysPastDue <= bucket.maxDays
    ) {
      return bucket.key;
    }
  }
  return buckets[buckets.length - 1].key;
}

export function previewAgingLabels(periods) {
  return agingBucketsFromPeriods(periods)
    .buckets.map((bucket) => bucket.label)
    .join(" · ");
}
