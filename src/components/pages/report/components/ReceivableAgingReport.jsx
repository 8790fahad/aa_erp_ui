import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { ChevronDown, FileDown, FileSpreadsheet, Loader2, X } from "lucide-react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { _fetchApi } from "@/redux/actions/api";
import { formatNumber1, formatNaira } from "@/components/router/utilities";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import moment from "moment";
import ExcelJS from "exceljs";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { aggregateCustomerAgingFromInvoices } from "../utils/receivableAgingFromInvoices";
import { parseAgingPeriods } from "@/utils/agingPeriods";
import AgingSettingsButton from "@/components/pages/dashboard/AgingSettingsButton";
import useSaveAgingPeriods from "@/hooks/useSaveAgingPeriods";
import ReceivableAgingSummaryTable from "./ReceivableAgingSummaryTable";
import BusinessDocumentHeader from "@/components/common/BusinessDocumentHeader";

export default function ReceivableAgingReport() {
  const { activeBusiness, user } = useSelector((state) => state.auth);
  const navigate = useNavigate();
  const facilityId = activeBusiness?.id;

  const [asAtDate, setAsAtDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [invoices, setInvoices] = useState([]);
  const [customerNameMap, setCustomerNameMap] = useState({});
  const [error, setError] = useState("");
  const [pdfExporting, setPdfExporting] = useState(false);
  const lastAutoFetchFacility = useRef(null);
  const reportExportRef = useRef(null);

  useEffect(() => {
    const today = new Date().toISOString().split("T")[0];
    setAsAtDate(today);
  }, []);

  const formatCurrency = formatNaira;

  const fetchAllOutstandingInvoices = useCallback(() => {
    if (!facilityId) {
      toast.error("No active business");
      return;
    }
    setLoading(true);
    setError("");
    const uid = user?.id || user?.user_id || "";
    _fetchApi(
      `/api/v1/get-outstanding-invoices?facilityId=${encodeURIComponent(
        facilityId,
      )}&userId=${encodeURIComponent(uid)}`,
      (response) => {
        setLoading(false);
        if (response?.success && Array.isArray(response.results)) {
          setInvoices(response.results);
        } else {
          setInvoices([]);
          toast.error(response?.message || "Unable to load outstanding invoices");
        }
      },
      (err) => {
        setLoading(false);
        console.error(err);
        setInvoices([]);
        setError("Unable to load outstanding invoices");
        toast.error("Unable to load outstanding invoices");
      },
    );
  }, [facilityId, user?.id, user?.user_id]);

  useEffect(() => {
    if (!facilityId) return;
    if (lastAutoFetchFacility.current === facilityId) return;
    lastAutoFetchFacility.current = facilityId;
    fetchAllOutstandingInvoices();
  }, [facilityId, fetchAllOutstandingInvoices]);

  useEffect(() => {
    if (!facilityId) return;
    _fetchApi(
      `/api/v1/get-customers-list/${facilityId}`,
      (response) => {
        if (response?.success) {
          const list = response.results || response.data || [];
          const map = {};
          list.forEach((c) => {
            const key = normalizeCustomerNo(c.customerNo || c.id);
            if (!key) return;
            map[key] = c.fullname || c.name || c.customerNo || key;
          });
          setCustomerNameMap(map);
        }
      },
      () => {},
    );
  }, [facilityId]);

  const enrichedInvoices = useMemo(
    () =>
      invoices.map((inv) => {
        if (inv.customer_name) return inv;
        const fallbackName =
          customerNameMap[normalizeCustomerNo(inv.ref_number)] || null;
        return fallbackName
          ? { ...inv, customer_name: fallbackName }
          : inv;
      }),
    [invoices, customerNameMap],
  );

  const agingPeriods = useMemo(
    () => parseAgingPeriods(activeBusiness?.aging_periods, "receivable"),
    [activeBusiness?.aging_periods],
  );
  const { saving: savingAging, save: saveAgingPeriods } =
    useSaveAgingPeriods("receivable");

  const { rows, totals, buckets } = useMemo(
    () =>
      aggregateCustomerAgingFromInvoices(
        enrichedInvoices,
        asAtDate,
        agingPeriods,
      ),
    [enrichedInvoices, asAtDate, agingPeriods],
  );

  const handleRunReport = () => {
    fetchAllOutstandingInvoices();
  };

  const handleExportExcel = useCallback(async () => {
    if (!rows.length) {
      toast.error("No rows to export");
      return;
    }
    try {
      const workbook = new ExcelJS.Workbook();
      const ws = workbook.addWorksheet("AR Aging");
      const colCount = (buckets?.length || 0) + 2;
      ws.columns = [
        { width: 36 },
        ...Array.from({ length: Math.max(colCount - 1, 1) }, () => ({
          width: 14,
        })),
      ];
      let r = 1;
      ws.mergeCells(r, 1, r, colCount);
      ws.getCell(r, 1).value =
        activeBusiness?.business_name || activeBusiness?.name || "Business";
      ws.getCell(r, 1).font = { bold: true, size: 14 };
      ws.getCell(r, 1).alignment = { horizontal: "center" };
      r++;
      ws.mergeCells(r, 1, r, colCount);
      ws.getCell(r, 1).value = "Accounts Receivable Aging Report";
      ws.getCell(r, 1).font = { bold: true, size: 12 };
      ws.getCell(r, 1).alignment = { horizontal: "center" };
      r++;
      ws.mergeCells(r, 1, r, colCount);
      ws.getCell(r, 1).value = `As at: ${moment(asAtDate).format("DD/MM/YYYY")}`;
      ws.getCell(r, 1).alignment = { horizontal: "center" };
      r += 2;

      const headers = [
        "Customer",
        ...(buckets || []).map((b) => b.label),
        "Total",
      ];
      headers.forEach((h, i) => {
        const c = ws.getCell(r, i + 1);
        c.value = h;
        c.font = { bold: true, color: { argb: "FFFFFFFF" } };
        c.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FF4B5563" },
        };
      });
      r++;

      const numStyle = { numFmt: "#,##0.00" };
      for (const row of rows) {
        ws.getCell(r, 1).value = `${row.customerName} (${row.customerNo})`;
        (buckets || []).forEach((bucket, i) => {
          ws.getCell(r, i + 2).value = row[bucket.key];
          ws.getCell(r, i + 2).numFmt = numStyle.numFmt;
        });
        const totalCol = (buckets?.length || 0) + 2;
        ws.getCell(r, totalCol).value = row.total;
        ws.getCell(r, totalCol).numFmt = numStyle.numFmt;
        ws.getCell(r, totalCol).font = { bold: true };
        r++;
      }
      ws.getCell(r, 1).value = "Totals";
      ws.getCell(r, 1).font = { bold: true };
      (buckets || []).forEach((bucket, i) => {
        ws.getCell(r, i + 2).value = totals[bucket.key];
        ws.getCell(r, i + 2).numFmt = numStyle.numFmt;
        ws.getCell(r, i + 2).font = { bold: true };
      });
      const totalCol = (buckets?.length || 0) + 2;
      ws.getCell(r, totalCol).value = totals.total;
      ws.getCell(r, totalCol).numFmt = numStyle.numFmt;
      ws.getCell(r, totalCol).font = { bold: true };

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ar-aging-${asAtDate}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);
      toast.success("Excel downloaded");
    } catch (e) {
      console.error(e);
      toast.error("Could not export Excel");
    }
  }, [rows, totals, buckets, activeBusiness, asAtDate]);

  const handleExportPdf = useCallback(async () => {
    const el = reportExportRef.current;
    if (!el) {
      toast.error("Report is not ready to export");
      return;
    }
    setPdfExporting(true);
    try {
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        logging: false,
        windowWidth: el.scrollWidth,
      });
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
      pdf.save(`ar-aging-${asAtDate}.pdf`);
      toast.success("PDF downloaded");
    } catch (e) {
      console.error(e);
      toast.error("Could not generate PDF");
    } finally {
      setPdfExporting(false);
    }
  }, [asAtDate]);

  return (
    <>
      <style>{`
        @media print {
          .no-print { display: none !important; }
          .print-content { padding: 0px; box-shadow: none; }
        }
      `}</style>
      <div className="min-h-screen bg-gray-50 p-1">
        <div className="max-w-7xl mx-auto space-y-3">
          <div className="bg-gray-100 rounded-lg px-2 py-2 no-print">
            <div className="flex flex-wrap items-end gap-3 justify-between">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="text-xs text-gray-600 block mb-1">
                    As at (aging date)
                  </label>
                  <input
                    type="date"
                    className="border rounded px-2 py-2 text-sm bg-white"
                    value={asAtDate}
                    onChange={(e) => setAsAtDate(e.target.value)}
                  />
                </div>
                <AgingSettingsButton
                  labeled
                  periods={agingPeriods}
                  saving={savingAging}
                  onSave={saveAgingPeriods}
                  title="Receivable aging periods"
                  description="Set overdue day ranges (for example 1 up to 30). Current is invoices that are not yet due."
                />
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <Button
                  type="button"
                  variant="default"
                  onClick={handleRunReport}
                  disabled={loading || !facilityId}
                >
                  {loading ? (
                    <>
                      <Loader2 className="inline h-4 w-4 mr-2 animate-spin" />
                      Loading…
                    </>
                  ) : (
                    "Run report"
                  )}
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="border-gray-300"
                      disabled={!rows.length || loading}
                    >
                      Export
                      <ChevronDown className="h-4 w-4 shrink-0 opacity-70" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem
                      className="cursor-pointer"
                      disabled={!rows.length || loading}
                      onClick={() => handleExportExcel()}
                    >
                      <FileSpreadsheet className="h-4 w-4 shrink-0" />
                      Export Excel
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="cursor-pointer"
                      disabled={!rows.length || loading || pdfExporting}
                      onClick={() => handleExportPdf()}
                    >
                      {pdfExporting ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                      ) : (
                        <FileDown className="h-4 w-4 shrink-0" />
                      )}
                      Export PDF
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button
                  type="button"
                  variant="destructive"
                  size="icon"
                  className="h-10 w-10 shrink-0"
                  onClick={() => navigate("/app/reports/accounting-reports")}
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>

          {loading && (
            <div className="space-y-4">
              <Skeleton className="h-48 w-full" />
            </div>
          )}

          {error && !loading && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <p className="text-red-800 text-sm">{error}</p>
            </div>
          )}

          {!loading && !error && (
            <div
              ref={reportExportRef}
              className="print-content bg-white border rounded-md overflow-hidden"
            >
              <BusinessDocumentHeader
                business={activeBusiness}
                title="Accounts Receivable Aging Report"
                numberLabel={`As at: ${moment(asAtDate).format("DD/MM/YYYY")}`}
                date={new Date()}
                dateFormat="dddd, DD MMMM YYYY hh:mm A [GMT]Z"
                className="mb-0 border-b border-blue-950"
              />

              {rows.length === 0 ? (
                <div className="px-3 py-12 text-center text-sm text-gray-500">
                  No outstanding receivables for this facility, or all invoices
                  are fully paid.
                </div>
              ) : (
                <ReceivableAgingSummaryTable
                  rows={rows}
                  totals={totals}
                  formatCurrency={formatCurrency}
                  buckets={buckets}
                  asAtDate={asAtDate}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function normalizeCustomerNo(value) {
  return String(value || "").trim().toUpperCase();
}
