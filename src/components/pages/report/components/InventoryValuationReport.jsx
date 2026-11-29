import { Fragment, useState, useEffect, useCallback, useRef } from "react";
import { useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { _fetchApi, _postApi } from "@/redux/actions/api";
import { formatNumber1, formatNaira } from "@/components/router/utilities";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Loader2,
  X,
  FileSpreadsheet,
  FileDown,
  ChevronDown,
} from "lucide-react";
import moment from "moment";
import ExcelJS from "exceljs";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { toast } from "sonner";
import BusinessDocumentHeader from "@/components/common/BusinessDocumentHeader";

function purchaseBillPath(reference) {
  const ref = String(reference || "").trim();
  if (!/^PB-/i.test(ref)) return null;
  return `/app/expenses/billing/product-supplier-bill-pdf?invoice_ref=${encodeURIComponent(ref)}&edit=1`;
}

function valuationMethodLabel(method) {
  const raw = String(method || "").trim().toUpperCase();
  if (raw === "BATCH") return "Batch by batch";
  if (raw === "SELLING") return "Selling price";
  if (raw === "AVCO") return "Weighted Average (AVCO)";
  if (raw === "FIFO") return "FIFO";
  if (raw === "LIFO") return "LIFO";
  return method || "";
}

function costPriceModeLabel(mode) {
  const raw = String(mode || "")
    .trim()
    .toUpperCase()
    .replace(/[_-]+/g, " ");
  if (raw === "PURCHASE" || raw === "PURCHASE PRICE") return "Purchase price";
  return "Batch cost";
}

function formatCell(value) {
  if (value === null || value === undefined || value === "") return "—";
  const v = Number(value);
  if (Number.isNaN(v)) return "—";
  if (Math.abs(v) < 0.005) return "—";
  if (v < 0) return `(${formatNumber1(Math.abs(v))})`;
  return formatNumber1(v);
}

function formatReportDate(dateString) {
  if (!dateString) return "";
  return new Date(dateString).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function formatLayerType(type) {
  const labels = {
    purchase: "Purchase",
    opening_balance: "Opening balance",
    opening: "Opening",
    production: "Production",
    adjustment: "Adjustment",
    sales: "Sale return",
    transfer: "Transfer",
  };
  return labels[type] || type || "—";
}

function groupCostRowsByUnitCost(rows) {
  const groups = [];
  const map = new Map();
  for (const row of rows || []) {
    const key = Number(row.cost_price || 0).toFixed(2);
    if (!map.has(key)) {
      const group = { costKey: key, cost: Number(key), rows: [] };
      map.set(key, group);
      groups.push(group);
    }
    map.get(key).rows.push(row);
  }
  let majorityKey = groups[0]?.costKey || "";
  let majorityQty = 0;
  for (const group of groups) {
    const qty = group.rows.reduce((sum, row) => sum + (Number(row.qty) || 0), 0);
    if (qty > majorityQty) {
      majorityQty = qty;
      majorityKey = group.costKey;
    }
  }
  return groups.map((group) => ({
    ...group,
    isDifferent: groups.length > 1 && group.costKey !== majorityKey,
  }));
}

function formatLayerDate(value) {
  if (!value) return "—";
  return moment(value).format("DD MMM YYYY");
}

function isDifferentBatchCost(item, differentSkuCosts) {
  const skuKey = String(item.sku || item.batch_no || "");
  const costKey = Number(item.cost_per_unit || 0).toFixed(2);
  const mix = differentSkuCosts.get(skuKey);
  return Boolean(mix?.hasDifferent && mix.majorityCost !== costKey);
}

function warehouseLabel(branch) {
  return (
    (branch?.storeName || branch?.branch_name || branch?.name || "").trim() ||
    `Warehouse #${branch?.id}`
  );
}

const FG_ITEM_TYPES = new Set([
  "finished good",
  "by-product",
  "resalable",
  "semi finished",
]);

export default function InventoryValuationReport() {
  const { activeBusiness } = useSelector((state) => state.auth);
  const navigate = useNavigate();
  const facilityId = activeBusiness?.id;
  const business = activeBusiness || {};
  const businessName =
    business.business_name || business.name || "Company";

  const [asOfDate, setAsOfDate] = useState(moment().format("YYYY-MM-DD"));
  const [valuationMethod, setValuationMethod] = useState("BATCH");
  const [costPriceMode, setCostPriceMode] = useState("PURCHASE");
  const [warehouseId, setWarehouseId] = useState("");
  const [productSku, setProductSku] = useState("");
  const [category, setCategory] = useState("");
  const [warehouses, setWarehouses] = useState([]);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [pdfExporting, setPdfExporting] = useState(false);
  const reportExportRef = useRef(null);
  const [layersOpen, setLayersOpen] = useState(false);
  const [layersLoading, setLayersLoading] = useState(false);
  const [layersError, setLayersError] = useState("");
  const [layersData, setLayersData] = useState(null);

  const openCostLayers = useCallback(
    (sku, itemName, unitCost) => {
      if (!facilityId || !asOfDate || !sku) return;
      setLayersOpen(true);
      setLayersLoading(true);
      setLayersError("");
      setLayersData({
        item: { name: itemName, sku, unitCost: unitCost ?? null },
        layers: [],
        byCost: [],
        totals: null,
        formula: null,
      });
      _postApi(
        "/api/reports/inventory-valuation/cost-layers",
        {
          facilityId,
          asOfDate,
          sku,
          valuationMethod,
          costPriceMode,
          ...(unitCost !== undefined && unitCost !== null && unitCost !== ""
            ? { unitCost: Number(unitCost) }
            : {}),
          ...(warehouseId ? { branchId: Number(warehouseId) } : {}),
        },
        (response) => {
          setLayersLoading(false);
          if (response.success && response.data) {
            setLayersData(response.data);
          } else {
            setLayersError(response.message || "Failed to load cost layers");
          }
        },
        () => {
          setLayersLoading(false);
          setLayersError("Could not load cost layers.");
        },
      );
    },
    [facilityId, asOfDate, warehouseId, valuationMethod, costPriceMode],
  );

  const fetchReport = useCallback(() => {
    if (!facilityId || !asOfDate) {
      setError("Select a facility and date.");
      return;
    }
    setLoading(true);
    setError("");
    _postApi(
      "/api/reports/inventory-valuation",
      {
        facilityId,
        asOfDate,
        valuationMethod,
        costPriceMode,
        ...(warehouseId ? { branchId: Number(warehouseId) } : {}),
        ...(productSku ? { sku: productSku } : {}),
        ...(category ? { category } : {}),
      },
      (response) => {
        setLoading(false);
        if (response.success && response.data) {
          setData(response.data);
          const stocked = Array.isArray(response.data.stockedWarehouses)
            ? response.data.stockedWarehouses
            : [];
          setWarehouses(
            stocked
              .filter((b) => b?.id != null && String(b.branch_name || "").trim())
              .sort((a, b) =>
                warehouseLabel(a).localeCompare(warehouseLabel(b)),
              ),
          );
        } else {
          setError(response.message || "Failed to load inventory report");
        }
      },
      () => {
        setLoading(false);
        setError("Could not load inventory valuation report.");
      }
    );
  }, [facilityId, asOfDate, valuationMethod, costPriceMode, warehouseId, productSku, category]);

  useEffect(() => {
    if (!facilityId) return;
    let cancelled = false;
    _fetchApi(
      `/api/products?facilityId=${encodeURIComponent(facilityId)}`,
      (res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        setProducts(
          list
            .filter((p) => {
              const type = String(p.item_type || p.itemType || "")
                .toLowerCase()
                .trim();
              return FG_ITEM_TYPES.has(type);
            })
            .sort((a, b) =>
              String(a.name || "").localeCompare(String(b.name || "")),
            ),
        );
      },
      () => {
        if (!cancelled) setProducts([]);
      },
    );
    _fetchApi(
      `/api/products/categories?facilityId=${encodeURIComponent(facilityId)}`,
      (res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        const names = [
          ...new Set(
            list
              .map((c) =>
                typeof c === "string"
                  ? c.trim()
                  : String(c.category || c.name || "").trim(),
              )
              .filter(Boolean),
          ),
        ].sort((a, b) => a.localeCompare(b));
        setCategories(names);
      },
      () => {
        if (!cancelled) setCategories([]);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [facilityId]);

  useEffect(() => {
    if (!facilityId || !asOfDate) return;
    fetchReport();
  }, [facilityId, asOfDate, fetchReport]);

  // ── Excel export ──────────────────────────────────────────────────────────
  const handleExportExcel = useCallback(async () => {
    if (!data) { toast.error("No report data to export"); return; }
    try {
      const wb = new ExcelJS.Workbook();
      const borderThin = {
        top: { style: "thin" }, left: { style: "thin" },
        bottom: { style: "thin" }, right: { style: "thin" },
      };
      const headerFill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
      const sectionFill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A5F" } };

      // ── Finished Goods sheet ──
      const colCount = 8;
      const wsFG = wb.addWorksheet("Finished Goods");
      wsFG.columns = [
        { width: 24 }, { width: 32 }, { width: 14 }, { width: 16 },
        { width: 16 }, { width: 18 }, { width: 18 }, { width: 16 },
      ];
      let r = 1;
      wsFG.mergeCells(r, 1, r, colCount);
      wsFG.getCell(r, 1).value = businessName;
      wsFG.getCell(r, 1).font = { bold: true, size: 14 };
      wsFG.getCell(r, 1).alignment = { horizontal: "center" };
      r++;
      wsFG.mergeCells(r, 1, r, colCount);
      wsFG.getCell(r, 1).value = "INVENTORY REPORT";
      wsFG.getCell(r, 1).font = { bold: true, size: 12 };
      wsFG.getCell(r, 1).alignment = { horizontal: "center" };
      r++;
      wsFG.mergeCells(r, 1, r, colCount);
      wsFG.getCell(r, 1).value = `As of ${moment(asOfDate).format("DD MMMM YYYY")}  |  Method: ${valuationMethodLabel(valuationMethod)}  |  Cost: ${costPriceModeLabel(costPriceMode)}`;
      wsFG.getCell(r, 1).alignment = { horizontal: "center" };
      r += 2;

      const fgHeaders = ["Store", "Product Name", "Qty", "Cost Price", "Selling Price", "Cost Amount", "Selling Amount", "Last Update"];
      fgHeaders.forEach((h, i) => {
        const c = wsFG.getCell(r, i + 1);
        c.value = h;
        c.font = { bold: true, color: { argb: "FFFFFFFF" } };
        c.fill = sectionFill;
        c.border = borderThin;
        c.alignment = i >= 2 && i <= 6 ? { horizontal: "right" } : { horizontal: "left" };
      });
      r++;

      const fgItems = (data.finishedGoods?.items || []).filter((item) => {
        if (!(parseFloat(item.quantity) > 0)) return false;
        const store = String(item.warehouse_name || item.warehouse_location || "").trim();
        if (!store || store === "—") return false;
        if (warehouseId && String(item.branch_id) !== String(warehouseId)) {
          return false;
        }
        return true;
      });
      let previousStore = "";
      for (const item of fgItems) {
        const store = item.warehouse_name || item.warehouse_location || "";
        wsFG.getCell(r, 1).value = store !== previousStore ? store : "";
        previousStore = store;
        wsFG.getCell(r, 2).value = item.product_name || "";
        const qtyCol = 3;
        wsFG.getCell(r, qtyCol).value = Number(item.quantity) || 0;
        wsFG.getCell(r, qtyCol + 1).value = Number(item.cost_per_unit) || 0;
        wsFG.getCell(r, qtyCol + 2).value = Number(item.selling_price) || 0;
        wsFG.getCell(r, qtyCol + 3).value = Number(item.total_value) || 0;
        wsFG.getCell(r, qtyCol + 4).value = Number(item.selling_amount) || 0;
        wsFG.getCell(r, qtyCol + 5).value = item.last_update
          ? moment(item.last_update).format("D MMM YYYY")
          : "";
        [qtyCol + 1, qtyCol + 2, qtyCol + 3, qtyCol + 4].forEach((col) => { wsFG.getCell(r, col).numFmt = "#,##0.00"; });
        [qtyCol, qtyCol + 1, qtyCol + 2, qtyCol + 3, qtyCol + 4].forEach((col) => { wsFG.getCell(r, col).alignment = { horizontal: "right" }; });
        for (let col = 1; col <= colCount; col++) wsFG.getCell(r, col).border = borderThin;
        r++;
      }
      r++;
      const totalLabelCol = 5;
      const costAmtCol = totalLabelCol + 1;
      const sellAmtCol = totalLabelCol + 2;
      wsFG.getCell(r, totalLabelCol).value = "TOTAL";
      wsFG.getCell(r, totalLabelCol).font = { bold: true };
      wsFG.getCell(r, costAmtCol).value = fgItems.reduce(
        (sum, item) => sum + (Number(item.total_value) || 0),
        0,
      );
      wsFG.getCell(r, sellAmtCol).value = fgItems.reduce(
        (sum, item) => sum + (Number(item.selling_amount) || 0),
        0,
      );
      [costAmtCol, sellAmtCol].forEach((col) => {
        wsFG.getCell(r, col).font = { bold: true };
        wsFG.getCell(r, col).numFmt = "#,##0.00";
        wsFG.getCell(r, col).alignment = { horizontal: "right" };
      });
      [totalLabelCol, costAmtCol, sellAmtCol].forEach((col) => { wsFG.getCell(r, col).border = borderThin; wsFG.getCell(r, col).fill = headerFill; });

      // ── Summary sheet ──
      const wsSummary = wb.addWorksheet("Summary");
      wsSummary.columns = [{ width: 36 }, { width: 22 }];
      r = 1;
      wsSummary.mergeCells(r, 1, r, 2);
      wsSummary.getCell(r, 1).value = businessName;
      wsSummary.getCell(r, 1).font = { bold: true, size: 14 };
      wsSummary.getCell(r, 1).alignment = { horizontal: "center" };
      r++;
      wsSummary.mergeCells(r, 1, r, 2);
      wsSummary.getCell(r, 1).value = "INVENTORY VALUATION SUMMARY";
      wsSummary.getCell(r, 1).font = { bold: true, size: 12 };
      wsSummary.getCell(r, 1).alignment = { horizontal: "center" };
      r++;
      wsSummary.mergeCells(r, 1, r, 2);
      wsSummary.getCell(r, 1).value = `As of ${moment(asOfDate).format("DD MMMM YYYY")}  |  Method: ${valuationMethodLabel(valuationMethod)}  |  Cost: ${costPriceModeLabel(costPriceMode)}`;
      wsSummary.getCell(r, 1).alignment = { horizontal: "center" };
      r += 2;

      const summaryRows = [
        ["Finished Goods", data.summary?.finishedGoodsTotal],
        ["TOTAL INVENTORY VALUE", data.summary?.totalInventoryValue],
        ["", ""],
        ["Finished Goods Items", data.finishedGoods?.itemCount],
        ["Low Stock Alerts", data.summary?.lowStockItems],
      ];
      summaryRows.forEach(([label, value]) => {
        if (!label) { r++; return; }
        const isTotal = label.startsWith("TOTAL");
        wsSummary.getCell(r, 1).value = label;
        wsSummary.getCell(r, 2).value = typeof value === "number" ? value : (Number(value) || 0);
        if (isTotal) {
          wsSummary.getRow(r).font = { bold: true };
          wsSummary.getCell(r, 2).numFmt = "#,##0.00";
          [1, 2].forEach((col) => { wsSummary.getCell(r, col).fill = headerFill; });
        } else if (typeof value === "number" || !Number.isNaN(Number(value))) {
          const isCount = ["Items", "Alerts"].some((k) => label.includes(k));
          if (!isCount) wsSummary.getCell(r, 2).numFmt = "#,##0.00";
        }
        wsSummary.getCell(r, 2).alignment = { horizontal: "right" };
        [1, 2].forEach((col) => wsSummary.getCell(r, col).border = borderThin);
        r++;
      });

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Inventory-Valuation-${asOfDate}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);
      toast.success("Excel file downloaded");
    } catch (e) {
      console.error(e);
      toast.error("Could not export Excel");
    }
  }, [data, businessName, asOfDate, valuationMethod, costPriceMode, warehouseId]);

  // ── PDF export ────────────────────────────────────────────────────────────
  const handleExportPdf = useCallback(async () => {
    const el = reportExportRef.current;
    if (!el) { toast.error("Report is not ready to export"); return; }
    setPdfExporting(true);
    try {
      const canvas = await html2canvas(el, { scale: 2, useCORS: true, logging: false, windowWidth: el.scrollWidth });
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF("p", "mm", "a4");
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const imgHeight = (canvas.height * pageWidth) / canvas.width;
      let y = 0;
      while (y < imgHeight) {
        if (y > 0) pdf.addPage();
        pdf.addImage(imgData, "PNG", 0, -y, pageWidth, imgHeight);
        y += pageHeight;
      }
      pdf.save(`Inventory-Valuation-${asOfDate}.pdf`);
      toast.success("PDF downloaded");
    } catch (e) {
      console.error(e);
      toast.error("Could not generate PDF");
    } finally {
      setPdfExporting(false);
    }
  }, [asOfDate]);

  // ── Render ────────────────────────────────────────────────────────────────
  // Filter out zero-qty items before rendering
  const storeName = (item) =>
    String(item.warehouse_name || item.warehouse_location || "").trim();
  const fgItems = (data?.finishedGoods?.items || []).filter((item) => {
    if (!(parseFloat(item.quantity) > 0)) return false;
    if (!storeName(item) || storeName(item) === "—") return false;
    if (warehouseId && String(item.branch_id) !== String(warehouseId)) {
      return false;
    }
    return true;
  });
  const visibleTotal = fgItems.reduce(
    (sum, item) => sum + (parseFloat(item.total_value) || 0),
    0,
  );
  const sellingTotal = fgItems.reduce(
    (sum, item) => sum + (parseFloat(item.selling_amount) || 0),
    0,
  );
  const isBatchMethod = String(valuationMethod || "").toUpperCase() === "BATCH";
  const isSellingMethod = String(valuationMethod || "").toUpperCase() === "SELLING";
  const layersAreBatch =
    String(layersData?.formula?.method || "").toUpperCase() === "BATCH" ||
    isBatchMethod;
  const layerCostGroups = groupCostRowsByUnitCost(layersData?.byCost);
  const tableHeaders = ["Store", "Product Name", "Qty", "Cost Price", "Selling Price", "Cost Amount", "Selling Amount", "Last Update"];
  const qtyColIndex = 2;
  const amountEndIndex = 6;
  const colCount = tableHeaders.length;
  const differentSkuCosts = fgItems.reduce((map, item) => {
    const sku = String(item.sku || item.batch_no || "");
    const costKey = Number(item.cost_per_unit || 0).toFixed(2);
    const qty = Number(item.quantity) || 0;
    if (!map.has(sku)) map.set(sku, { qtyByCost: new Map() });
    const entry = map.get(sku);
    entry.qtyByCost.set(costKey, (entry.qtyByCost.get(costKey) || 0) + qty);
    return map;
  }, new Map());
  for (const entry of differentSkuCosts.values()) {
    let majorityCost = "";
    let majorityQty = -1;
    for (const [costKey, qty] of entry.qtyByCost) {
      if (qty > majorityQty) {
        majorityQty = qty;
        majorityCost = costKey;
      }
    }
    entry.majorityCost = majorityCost;
    entry.hasDifferent = entry.qtyByCost.size > 1;
  }
  const storeGroups = fgItems.reduce((groups, item) => {
    const name = storeName(item);
    const last = groups[groups.length - 1];
    if (!last || last.store !== name) {
      groups.push({ store: name, items: [item] });
    } else {
      last.items.push(item);
    }
    return groups;
  }, []);
  const selectedWarehouse = warehouses.find(
    (b) => String(b.id) === String(warehouseId),
  );
  const selectedProduct = products.find(
    (p) => (p.sku || String(p.id)) === productSku,
  );
  const filterExtra = [
    selectedWarehouse ? warehouseLabel(selectedWarehouse) : null,
    category || null,
    selectedProduct?.name || null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <style>{`
        @media print {
          .no-print { display: none !important; }
          .print-content { padding: 0; box-shadow: none; }
          @page { margin: 8mm; size: A4 portrait; }
          html, body { background: #fff !important; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
        }
      `}</style>
      <div className="min-h-screen bg-gray-50 p-1 print:bg-white print:p-0">
        <div className="max-w-7xl mx-auto">

          {/* ── Controls bar ── */}
          <div className="bg-gray-100 rounded-lg no-print px-2 py-2 mb-2">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between lg:flex-wrap">
              <div className="flex min-w-0 flex-1 flex-wrap items-end gap-3">
                <div className="flex min-w-[12rem] flex-col gap-1">
                  <label className="text-sm font-semibold text-gray-700">As of Date</label>
                  <input
                    type="date"
                    value={asOfDate}
                    onChange={(e) => setAsOfDate(e.target.value)}
                    className="h-10 rounded border border-gray-300 bg-white px-3 text-sm"
                  />
                </div>
                <div className="flex min-w-[15rem] flex-col gap-1">
                  <label className="text-sm font-semibold text-gray-700">
                    Valuation Method
                  </label>
                  <select
                    value={valuationMethod}
                    onChange={(e) => setValuationMethod(e.target.value)}
                    className="h-10 rounded border border-gray-300 bg-white px-3 text-sm"
                  >
                    <option value="BATCH">Batch by batch</option>
                    <option value="SELLING">Selling price</option>
                    <option value="AVCO">Weighted Average (AVCO)</option>
                    <option value="FIFO">FIFO</option>
                    <option value="LIFO">LIFO</option>
                  </select>
                </div>
                <div className="flex min-w-[14rem] flex-col gap-1">
                  <label className="text-sm font-semibold text-gray-700">
                    Cost price
                  </label>
                  <select
                    value={costPriceMode}
                    onChange={(e) => setCostPriceMode(e.target.value)}
                    className="h-10 rounded border border-gray-300 bg-white px-3 text-sm"
                  >
                    <option value="PURCHASE">Purchase price</option>
                    <option value="BATCH">Batch cost</option>
                  </select>
                </div>
                <div className="flex min-w-[12rem] flex-col gap-1">
                  <label className="text-sm font-semibold text-gray-700">
                    Warehouse
                  </label>
                  <select
                    value={warehouseId}
                    onChange={(e) => setWarehouseId(e.target.value)}
                    className="h-10 rounded border border-gray-300 bg-white px-3 text-sm"
                  >
                    <option value="">All warehouses</option>
                    {warehouses.map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {warehouseLabel(b)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex min-w-[12rem] flex-col gap-1">
                  <label className="text-sm font-semibold text-gray-700">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value);
                      setProductSku("");
                    }}
                    className="h-10 rounded border border-gray-300 bg-white px-3 text-sm"
                  >
                    <option value="">All categories</option>
                    {categories.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex min-w-[14rem] max-w-[18rem] flex-col gap-1">
                  <label className="text-sm font-semibold text-gray-700">
                    Product
                  </label>
                  <select
                    value={productSku}
                    onChange={(e) => setProductSku(e.target.value)}
                    className="h-10 rounded border border-gray-300 bg-white px-3 text-sm"
                  >
                    <option value="">All products</option>
                    {products
                      .filter((p) =>
                        category
                          ? String(p.category || "").trim() === category
                          : true,
                      )
                      .map((p) => (
                        <option key={p.sku || p.id} value={p.sku || String(p.id)}>
                          {p.name}
                          {p.sku ? ` (${p.sku})` : ""}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="destructive"
                  size="lg"
                  className="h-10"
                  onClick={() => navigate("/app/reports/accounting-reports")}
                >
                  <X className="h-4 w-4 shrink-0" />
                  Close
                </Button>
                <button
                  type="button"
                  onClick={fetchReport}
                  disabled={loading}
                  className="inline-flex h-10 items-center justify-center rounded border border-gray-300 bg-white px-4 text-sm font-medium hover:bg-gray-50 disabled:opacity-60"
                >
                  {loading ? (
                    <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Loading</>
                  ) : "Run report"}
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" size="lg" className="h-10 border-gray-300" disabled={!data || loading}>
                      Export
                      <ChevronDown className="h-4 w-4 shrink-0 opacity-70" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem className="cursor-pointer" disabled={!data || loading} onClick={handleExportExcel}>
                      <FileSpreadsheet className="h-4 w-4 shrink-0" />
                      Export Excel
                    </DropdownMenuItem>
                    <DropdownMenuItem className="cursor-pointer" disabled={!data || loading || pdfExporting} onClick={handleExportPdf}>
                      {pdfExporting ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <FileDown className="h-4 w-4 shrink-0" />}
                      Export PDF
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 rounded p-4 mb-4 text-red-800 no-print">{error}</div>
          )}
          {loading && !data && (
            <div className="text-center py-12 text-gray-500">Loading…</div>
          )}

          {data && (
            <div ref={reportExportRef} className="print-content">

              {/* ── Blue header band ── */}
              <BusinessDocumentHeader
                business={business}
                title="INVENTORY REPORT"
                numberLabel={`As of ${formatReportDate(asOfDate)}`}
                extraLine={`Method: ${valuationMethodLabel(valuationMethod)} · Cost: ${costPriceModeLabel(costPriceMode)}${
                  isSellingMethod
                    ? " · valued at the selling price"
                    : ""
                }${filterExtra ? ` · ${filterExtra}` : ""}`}
                date={new Date()}
                dateFormat="dddd, DD MMMM YYYY hh:mm A [GMT]Z"
                className="mb-0"
              />

              {/* ── Summary cards (commented out — data shown in tables below) ── */}
              {/* <div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-3">
                {[
                  { label: "Total Inventory Value", value: summary.totalInventoryValue, highlight: true },
                  { label: "Raw Materials", value: summary.rawMaterialsTotal },
                  { label: "Finished Goods", value: summary.finishedGoodsTotal },
                  { label: "Low Stock Alerts", value: summary.lowStockItems, isCount: true, warn: summary.lowStockItems > 0 },
                ].map(({ label, value, highlight, isCount, warn }) => (
                  <div key={label} className={`rounded border px-4 py-3 ${highlight ? "bg-blue-900 text-white border-blue-800" : warn ? "bg-red-50 border-red-200" : "bg-white border-gray-200"}`}>
                    <p className={`text-xs font-semibold uppercase tracking-wide ${highlight ? "text-blue-200" : warn ? "text-red-600" : "text-gray-500"}`}>{label}</p>
                    <p className={`text-xl font-bold mt-1 tabular-nums ${highlight ? "text-white" : warn ? "text-red-700" : "text-gray-900"}`}>
                      {isCount ? (value ?? 0) : `₦${formatNumber1(value || 0)}`}
                    </p>
                  </div>
                ))}
              </div> */}

              {/* ── Goods table ── */}
              <div className="bg-white border border-gray-300 rounded-sm overflow-hidden shadow-sm mb-4">
                <div className="bg-gray-600 px-3 py-2">
                  <h2 className="text-sm font-bold text-white uppercase tracking-wide">
                    Inventory Report — {fgItems.length} items
                  </h2>
                  {isSellingMethod || isBatchMethod ? (
                    <p className="text-xs text-gray-200 mt-0.5">
                      {isSellingMethod
                        ? "One line per product in each store. The valuation is the selling amount. Cost price is the purchase price on the product."
                        : "Each purchase price stays on its own line. The valuation is the cost amount."}
                    </p>
                  ) : null}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead className="bg-gray-100 border-b-2 border-gray-300">
                      <tr>
                        {tableHeaders.map((h, i) => (
                          <th key={h} className={`px-3 py-2 text-xs font-bold text-gray-700 uppercase border-r border-gray-200 ${i >= qtyColIndex && i <= amountEndIndex ? "text-right" : "text-left"}`}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {fgItems.length === 0 ? (
                        <tr><td colSpan={colCount} className="px-3 py-6 text-center text-gray-400 text-sm">No goods found</td></tr>
                      ) : storeGroups.map((group) => (
                        <Fragment key={group.store}>
                        {group.items.map((item, idx) => (
                          <tr
                            key={`${group.store}-${item.sku}-${item.cost_per_unit}-${item.branch_id ?? idx}`}
                            className={`border-b border-gray-100 hover:bg-gray-50/80 ${
                              isBatchMethod && isDifferentBatchCost(item, differentSkuCosts)
                                ? "bg-amber-50"
                                : ""
                            }`}
                          >
                            {idx === 0 ? (
                              <td rowSpan={group.items.length} className="px-3 py-1.5 align-top font-semibold text-gray-900 border-r border-gray-200 bg-gray-50">
                                {group.store}
                              </td>
                            ) : null}
                            <td className="px-3 py-1.5 text-gray-900 border-r border-gray-100">{item.product_name}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums border-r border-gray-100">{formatCell(item.quantity)}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums border-r border-gray-100">
                              <button
                                type="button"
                                className="tabular-nums text-blue-700 underline decoration-dotted underline-offset-2 hover:text-blue-900"
                                title="View receipts at this purchase amount"
                                onClick={() =>
                                  openCostLayers(
                                    item.sku || item.batch_no,
                                    item.product_name,
                                    item.cost_per_unit,
                                  )
                                }
                              >
                                {formatNaira(item.cost_per_unit)}
                              </button>
                            </td>
                            <td className="px-3 py-1.5 text-right tabular-nums border-r border-gray-100">{formatNaira(item.selling_price)}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums border-r border-gray-100">{formatNaira(item.total_value)}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums font-semibold border-r border-gray-100">{formatNaira(item.selling_amount)}</td>
                            <td className="px-3 py-1.5 text-gray-600 border-r border-gray-100">
                              {item.last_update ? moment(item.last_update).format("D MMM YYYY") : "—"}
                            </td>
                          </tr>
                        ))}
                        </Fragment>
                      ))}
                    </tbody>
                    <tfoot className="bg-gray-50 border-t-2 border-gray-400">
                      <tr>
                        <td colSpan={5} className="px-3 py-2 font-bold text-gray-900 text-right border-r border-gray-200">Total</td>
                        <td className={`px-3 py-2 text-right tabular-nums text-gray-900 border-r border-gray-200 ${isSellingMethod ? "" : "font-bold"}`}>
                          {formatNaira(visibleTotal)}
                          {!isSellingMethod ? (
                            <div className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Valuation</div>
                          ) : null}
                        </td>
                        <td className={`px-3 py-2 text-right tabular-nums text-gray-900 border-r border-gray-200 ${isSellingMethod ? "font-bold" : ""}`}>
                          {formatNaira(sellingTotal)}
                          {isSellingMethod ? (
                            <div className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">Valuation</div>
                          ) : null}
                        </td>
                        <td className="border-r border-gray-200" />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* ── Grand total footer ── */}
              {/* <div className="bg-blue-900 text-white rounded-sm px-4 py-3 flex items-center justify-between">
                <span className="text-sm font-bold uppercase tracking-wide">Total Inventory Value</span>
                <span className="text-xl font-bold tabular-nums">₦{formatNumber1(summary.totalInventoryValue || 0)}</span>
              </div> */}

              <div className="mt-2 text-xs text-gray-500 text-right">
                Generated: {data.reportInfo?.generatedAt} | Method: {valuationMethodLabel(data.reportInfo?.valuationMethod)} | Cost: {costPriceModeLabel(data.reportInfo?.costPriceMode || costPriceMode)}
              </div>
            </div>
          )}
        </div>
      </div>

      <Dialog open={layersOpen} onOpenChange={setLayersOpen}>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>
              {layersData?.item?.name
                ? `Unit cost — ${layersData.item.name}`
                : "Unit cost"}
            </DialogTitle>
            <DialogDescription>
              {layersData?.item?.sku ? `SKU ${layersData.item.sku}` : "Cost"}
              {layersData?.item?.unitCost != null || layersData?.item?.unit_cost != null
                ? ` · ₦${formatCell(layersData.item.unitCost ?? layersData.item.unit_cost)}`
                : ""}
              {asOfDate ? ` · as of ${formatReportDate(asOfDate)}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[70vh] overflow-y-auto space-y-4">
            {layersLoading && (
              <div className="flex items-center gap-2 text-sm text-gray-600 py-8 justify-center">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading cost…
              </div>
            )}
            {!layersLoading && layersError && (
              <p className="text-sm text-red-700">{layersError}</p>
            )}
            {!layersLoading && !layersError && layersData && (
              <>
                <p className="text-sm text-gray-600">
                  {layersData.formula?.expression ||
                    "SUM(receipt qty × unit cost) ÷ SUM(receipt qty). Every quantity received up to this date is included."}
                </p>
                {(layersData.byCost || []).length > 0 && (
                  <div className="border rounded">
                    <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500 bg-gray-50 border-b">
                      {layersAreBatch ? "Remaining stock by purchase amount" : "Costs that accumulated"}
                    </p>
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 border-b">
                        <tr>
                          {layersAreBatch ? (
                            <>
                              <th className="px-3 py-2 text-left">Store</th>
                              <th className="px-3 py-2 text-right">Unit cost (₦)</th>
                              <th className="px-3 py-2 text-right">Qty</th>
                              <th className="px-3 py-2 text-right">Value (₦)</th>
                            </>
                          ) : (
                            <>
                              <th className="px-3 py-2 text-left">Type</th>
                              <th className="px-3 py-2 text-right">Unit cost (₦)</th>
                              <th className="px-3 py-2 text-right">Qty</th>
                              <th className="px-3 py-2 text-right">Value (₦)</th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {layersAreBatch
                          ? layerCostGroups.map((group) => (
                              <Fragment key={group.costKey}>
                                {layerCostGroups.length > 1 ? (
                                  <tr className={group.isDifferent ? "bg-amber-100" : "bg-sky-50"}>
                                    <td colSpan={4} className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide">
                                      {group.isDifferent
                                        ? `Different purchase amount ₦${formatCell(group.cost)}`
                                        : `Purchase amount ₦${formatCell(group.cost)}`}
                                    </td>
                                  </tr>
                                ) : null}
                                {group.rows.map((row, idx) => (
                                  <tr
                                    key={`${row.warehouse_name || "store"}-${row.cost_price}-${idx}`}
                                    className={`border-b ${group.isDifferent ? "bg-amber-50" : ""}`}
                                  >
                                    <td className="px-3 py-1.5">{row.warehouse_name || "—"}</td>
                                    <td className="px-3 py-1.5 text-right tabular-nums font-semibold">{formatCell(row.cost_price)}</td>
                                    <td className="px-3 py-1.5 text-right tabular-nums">{formatCell(row.qty)}</td>
                                    <td className="px-3 py-1.5 text-right tabular-nums">{formatCell(row.value)}</td>
                                  </tr>
                                ))}
                              </Fragment>
                            ))
                          : layersData.byCost.map((row, idx) => (
                              <tr key={`${row.type}-${row.cost_price}-${idx}`} className="border-b">
                                <td className="px-3 py-1.5">{formatLayerType(row.type)}</td>
                                <td className="px-3 py-1.5 text-right tabular-nums">{formatCell(row.cost_price)}</td>
                                <td className="px-3 py-1.5 text-right tabular-nums">{formatCell(row.qty)}</td>
                                <td className="px-3 py-1.5 text-right tabular-nums">{formatCell(row.value)}</td>
                              </tr>
                            ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <div className="border rounded">
                  <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-gray-500 bg-gray-50 border-b">
                    Receipt lines
                  </p>
                  {(layersData.layers || []).length === 0 ? (
                    <p className="px-3 py-6 text-sm text-gray-500 italic">
                      No receipts as of this date. The unit cost is the product cost price.
                    </p>
                  ) : (
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 border-b">
                        <tr>
                          <th className="px-3 py-2 text-left">Date</th>
                          <th className="px-3 py-2 text-left">Type</th>
                          <th className="px-3 py-2 text-left">Reference</th>
                          <th className="px-3 py-2 text-right">Qty</th>
                          <th className="px-3 py-2 text-right">Unit cost (₦)</th>
                          <th className="px-3 py-2 text-right">Line value (₦)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {layersData.layers.map((row) => {
                          const rowCost = Number(row.cost_price || 0).toFixed(2);
                          const differentCost = layerCostGroups.some(
                            (group) => group.isDifferent && group.costKey === rowCost,
                          );
                          return (
                          <tr key={row.id} className={`border-b ${differentCost ? "bg-amber-50" : ""}`}>
                            <td className="px-3 py-1.5">{formatLayerDate(row.txn_date)}</td>
                            <td className="px-3 py-1.5">{formatLayerType(row.type)}</td>
                            <td className="px-3 py-1.5 text-xs">
                              {purchaseBillPath(row.reference_number) ? (
                                <Link
                                  to={purchaseBillPath(row.reference_number)}
                                  className="font-medium text-[var(--aa-navy)] underline"
                                >
                                  {row.reference_number}
                                </Link>
                              ) : (
                                row.reference_number || "—"
                              )}
                            </td>
                            <td className="px-3 py-1.5 text-right tabular-nums">{formatCell(row.qty_in)}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums">{formatCell(row.cost_price)}</td>
                            <td className="px-3 py-1.5 text-right tabular-nums">{formatCell(row.line_value)}</td>
                          </tr>
                          );
                        })}
                      </tbody>
                      <tfoot className="bg-gray-50 border-t">
                        <tr>
                          <td colSpan={3} className="px-3 py-2 font-semibold text-right">
                            Total receipts
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums">
                            {formatCell(layersData.totals?.receiptQty)}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums">
                            {formatCell(layersData.totals?.avcoCost)}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums">
                            {formatCell(layersData.totals?.receiptValue)}
                          </td>
                        </tr>
                        <tr>
                          <td colSpan={5} className="px-3 py-2 text-right text-gray-600">
                            {layersAreBatch
                              ? "Qty on hand × this purchase amount"
                              : "Qty on hand × average cost"}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums">
                            {formatCell(layersData.totals?.stockQty)} × {formatCell(layersData.totals?.avcoCost)} = {formatCell(layersData.totals?.totalValue)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  )}
                </div>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
