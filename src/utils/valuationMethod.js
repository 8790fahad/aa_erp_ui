/** Canonical inventory valuation methods shown in the UI. */

export const VALUATION_METHOD_OPTIONS = [
  { value: "AVCO", label: "AVCO" },
  { value: "FIFO", label: "FIFO" },
  { value: "LIFO", label: "LIFO" },
];

export function formatValuationMethod(method) {
  const raw = String(method || "")
    .trim()
    .toUpperCase()
    .replace(/[_-]+/g, " ");
  if (raw === "FIFO") return "FIFO";
  if (raw === "LIFO") return "LIFO";
  if (raw === "DEFAULT COST" || raw === "DEFAULT_COST") return "default_cost";
  return "AVCO";
}

export function toValuationMethodFormValue(method) {
  const formatted = formatValuationMethod(method);
  return formatted === "default_cost" ? "AVCO" : formatted;
}
