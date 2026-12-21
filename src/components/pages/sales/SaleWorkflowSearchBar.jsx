import { useCallback, useEffect, useRef, useState } from "react";
import { ScanLine, Search } from "lucide-react";
import { toast } from "sonner";
import useScanDetection from "@/hooks/useScanDetection";
import { _fetchApi } from "@/redux/actions/api";

/**
 * Search + barcode-scan lookup for sale / pack codes (and customer name filter) in sales process UIs.
 */
export default function SaleWorkflowSearchBar({
  facilityId,
  rows = [],
  getRowCode = (r) => r.sale_code,
  onSelect,
  onQueryChange,
  placeholder = "Search or scan sale / customer…",
  className = "",
  remote = false,
  initialQuery = "",
  onResolve,
}) {
  const [query, setQuery] = useState(initialQuery || "");
  const inputRef = useRef(null);
  const lastResolvedCode = useRef("");
  const remoteRequest = useRef(null);

  useEffect(() => () => remoteRequest.current?.abort(), []);

  const setQueryValue = useCallback(
    (value) => {
      setQuery(value);
      onQueryChange?.(value);
    },
    [onQueryChange],
  );

  const resolveAndSelect = useCallback(
    (raw, { fromScan = false, automatic = false } = {}) => {
      const code = String(raw || "").trim();
      if (!code) return;

      if (onResolve) {
        lastResolvedCode.current = code;
        setQueryValue(code);
        onResolve(code, { automatic });
        return;
      }

      if (remote) {
        if (!facilityId) {
          toast.error(`No match for ${code}`);
          return;
        }
        lastResolvedCode.current = code;
        remoteRequest.current?.abort();
        remoteRequest.current = new AbortController();
        _fetchApi(
          `/api/v1/sale-workflows/one?facilityId=${encodeURIComponent(
            facilityId,
          )}&saleCode=${encodeURIComponent(code)}`,
          (res) => {
            const found = res?.results || res?.result;
            if (res?.success && found) {
              lastResolvedCode.current = found.sale_code || code;
              onSelect?.(found, found.sale_code || code);
              setQueryValue(found.sale_code || code);
              toast.success(`Opened ${found.sale_code || code}`);
            } else {
              toast.error(res?.message || `No invoice found for ${code}`);
            }
          },
          () => toast.error(`No invoice found for ${code}`),
          undefined,
          { signal: remoteRequest.current.signal },
        );
        return;
      }

      const needle = code.toLowerCase();
      const list = rows || [];
      const fourDigit = /^\d{4}$/.test(needle);
      const codeMatches = (value) => {
        const text = String(value || "").toLowerCase();
        if (!text) return false;
        if (text === needle) return true;
        if (fourDigit && (text === `inv-${needle}` || text.endsWith(`-${needle}`))) {
          return true;
        }
        return false;
      };

      const exactCodeMatch = list.find(
        (r) =>
          codeMatches(getRowCode(r)) ||
          codeMatches(r.sale_code) ||
          codeMatches(r.pack_code),
      );
      if (exactCodeMatch) {
        onSelect?.(exactCodeMatch, code);
        setQueryValue(code);
        toast.success(`Found ${exactCodeMatch.sale_code || code}`);
        return;
      }

      const customerMatches = list.filter((r) => {
        const name = String(r.customer_name || "").toLowerCase();
        const no = String(r.customer_no || "").toLowerCase();
        return name.includes(needle) || no.includes(needle);
      });
      if (customerMatches.length === 1) {
        const match = customerMatches[0];
        onSelect?.(match, match.sale_code || code);
        setQueryValue(code);
        toast.success(`Found ${match.sale_code || code}`);
        return;
      }
      if (customerMatches.length > 1) {
        setQueryValue(code);
        if (fromScan) {
          toast.message(`${customerMatches.length} matches`, {
            description: "Refine by invoice code or customer name",
          });
        }
        return;
      }

      // Typed customer filter with no exact hit — keep query for list filtering.
      if (!fromScan && code.length >= 2) {
        setQueryValue(code);
        return;
      }

      if (!facilityId) {
        toast.error(`No match for ${code}`);
        return;
      }

      _fetchApi(
        `/api/v1/sale-workflows/one?facilityId=${encodeURIComponent(
          facilityId,
        )}&saleCode=${encodeURIComponent(code)}`,
        (res) => {
          if (res?.success && (res.results || res.result)) {
            const found = res.results || res.result;
            onSelect?.(found, code);
            setQueryValue(code);
            toast.success(`Opened ${code}`);
          } else {
            toast.error(res?.message || `No sale found for ${code}`);
          }
        },
        () => toast.error(`No sale found for ${code}`),
      );
    },
    [facilityId, getRowCode, onResolve, onSelect, remote, rows, setQueryValue],
  );

  useEffect(() => {
    if (!remote && !onResolve) return undefined;
    const code = query.trim();
    // Invoice counters grow past four digits. Short codes still work on Enter.
    const invoice = /^(?:INV-)?\d{4,}$/i.test(code);
    const pack = onResolve && /^INV-\d+-B\d+$/i.test(code);
    if ((!invoice && !pack) || lastResolvedCode.current === code) return undefined;
    const timer = setTimeout(() => {
      if (lastResolvedCode.current !== code) {
        resolveAndSelect(code, { automatic: true });
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [onResolve, query, remote, resolveAndSelect]);

  const handleBarcodeScan = useCallback(
    (code) => {
      const tag = String(document.activeElement?.tagName || "").toLowerCase();
      if (tag === "textarea") return;
      // The focused input already handles Enter and debouncing. A rapid
      // fragment of a typed invoice must not replace the whole input.
      if ((onResolve || remote) && document.activeElement === inputRef.current) {
        return;
      }
      resolveAndSelect(code, { fromScan: true });
    },
    [onResolve, remote, resolveAndSelect],
  );

  useScanDetection({
    onComplete: handleBarcodeScan,
    minLength: 3,
  });

  return (
    <div className={`relative ${className}`}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
      <input
        ref={inputRef}
        type="search"
        value={query}
        onChange={(e) => {
          remoteRequest.current?.abort();
          lastResolvedCode.current = "";
          setQueryValue(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            resolveAndSelect(query);
            if (onResolve || remote) e.currentTarget.select();
          }
        }}
        placeholder={placeholder}
        className="w-full rounded-md border border-gray-300 bg-white py-2 pl-9 pr-10 text-sm outline-none focus:border-[var(--aa-accent)] focus:ring-1 focus:ring-[var(--aa-accent)]"
        autoComplete="off"
      />
      <button
        type="button"
        title="Scan barcode / focus for USB scanner"
        aria-label="Scan barcode"
        onClick={() => {
          inputRef.current?.focus();
          inputRef.current?.select();
          toast.message("Ready to scan", {
            description: "Scan a sale barcode with your scanner",
          });
        }}
        className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-blue-600 hover:bg-slate-100"
      >
        <ScanLine className="h-4 w-4" />
      </button>
    </div>
  );
}
