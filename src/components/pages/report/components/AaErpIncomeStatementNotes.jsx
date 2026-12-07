import { useCallback, useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, FileDown, Loader2, X } from "lucide-react";
import moment from "moment";
import { toast } from "sonner";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { _postApi } from "@/redux/actions/api";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import IncomeStatementNotesSection from "./IncomeStatementNotesSection";
import BusinessDocumentHeader from "@/components/common/BusinessDocumentHeader";
import useFinancialYear from "@/hooks/useFinancialYear";

export default function AaErpIncomeStatementNotes() {
  const { activeBusiness } = useSelector((state) => state.auth);
  const facilityId = activeBusiness?.id;
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const notesExportRef = useRef(null);
  const { defaultFromDate, defaultToDate } = useFinancialYear();

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reportData, setReportData] = useState(location.state?.reportData ?? null);
  const [pdfExporting, setPdfExporting] = useState(false);

  const highlightNoteRef = searchParams.get("note") || "";

  useEffect(() => {
    const from =
      searchParams.get("from") ||
      location.state?.fromDate ||
      defaultFromDate;
    const to =
      searchParams.get("to") ||
      location.state?.toDate ||
      defaultToDate;
    if (from && to) {
      setFromDate(from);
      setToDate(to);
    }
  }, [searchParams, location.state, defaultFromDate, defaultToDate]);

  const fetchNotesData = useCallback(() => {
    if (!facilityId || !fromDate || !toDate) return;
    setLoading(true);
    setError("");
    _postApi(
      "/accounting/income-statement",
      { facilityId, fromDate, toDate, includeGlEntries: true },
      (response) => {
        setLoading(false);
        if (response.success && response.data) {
          setReportData(response.data);
        } else {
          setError(response.message || "Failed to load notes");
        }
      },
      (err) => {
        setLoading(false);
        console.error(err);
        setError("An error occurred while loading notes");
      }
    );
  }, [facilityId, fromDate, toDate]);

  useEffect(() => {
    if (fromDate && toDate && facilityId) {
      fetchNotesData();
    }
  }, [fromDate, toDate, facilityId, fetchNotesData]);

  const allNotes = Array.isArray(reportData?.notes) ? reportData.notes : [];
  const visibleNotes = highlightNoteRef
    ? allNotes.filter((note) => String(note.noteRef) === String(highlightNoteRef))
    : allNotes;
  const currentYearLabel = toDate ? moment(toDate).format("YYYY") : "";

  const handleNoteFilterChange = (value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set("note", value);
    else next.delete("note");
    setSearchParams(next, { replace: true });
  };

  const backToStatement = () => {
    navigate("/app/reports/accounting-reports/aa_erp-income-statement", {
      state: { fromDate, toDate },
    });
  };

  const openAccountLedger = (code, name) => {
    const accountCode = String(code || "").trim();
    if (!accountCode) return;
    navigate(
      `/app/reports/account-ledger-report?accounts=${encodeURIComponent(
        accountCode,
      )}&from=${fromDate}&to=${toDate}&name=${encodeURIComponent(
        name || accountCode,
      )}`,
    );
  };

  const handleExportPdf = async () => {
    const el = notesExportRef.current;
    if (!el) {
      toast.error("Notes are not ready to export");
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
      const pdf = new jsPDF("l", "mm", "a4");
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const imgHeight = (canvas.height * pageWidth) / canvas.width;
      let y = 0;
      while (y < imgHeight) {
        if (y > 0) pdf.addPage("l", "mm", "a4");
        pdf.addImage(imgData, "PNG", 0, -y, pageWidth, imgHeight);
        y += pageHeight;
      }
      pdf.save(`income-statement-notes-${toDate}.pdf`);
      toast.success("PDF downloaded");
    } catch (e) {
      console.error(e);
      toast.error("Could not generate PDF");
    } finally {
      setPdfExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-1">
      <div className="max-w-7xl mx-auto">
        <div className="bg-gray-100 px-2 py-2 mb-2 rounded-lg overflow-x-auto">
          <div className="flex w-full min-w-max flex-nowrap items-center justify-between gap-3">
            <div className="flex shrink-0 flex-nowrap items-center gap-2 text-sm text-gray-700">
              <span className="font-semibold">Notes to the Income Statement</span>
              {fromDate && toDate && (
                <span className="text-gray-600">
                  ({moment(fromDate).format("DD/MM/YYYY")} – {moment(toDate).format("DD/MM/YYYY")})
                </span>
              )}
            </div>
            <div className="flex shrink-0 flex-nowrap items-center gap-2 sm:gap-3">
              {allNotes.length > 0 && (
                <label className="flex items-center gap-2 text-sm text-gray-700 whitespace-nowrap">
                  <span className="font-medium">Filter by note</span>
                  <select
                    value={highlightNoteRef}
                    onChange={(e) => handleNoteFilterChange(e.target.value)}
                    className="h-10 rounded-md border border-gray-300 bg-white px-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[14rem]"
                  >
                    <option value="">All notes</option>
                    {allNotes.map((note) => (
                      <option key={`filter-note-${note.noteRef}`} value={String(note.noteRef)}>
                        Note {note.noteRef}
                        {note.title || note.description
                          ? ` — ${note.title || note.description}`
                          : ""}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="h-10 shrink-0 border-gray-300 whitespace-nowrap"
                onClick={backToStatement}
              >
                <ArrowLeft className="h-4 w-4 mr-1" />
                Income Statement
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="lg"
                className="h-10 shrink-0"
                onClick={() => navigate("/app/reports/accounting-reports")}
              >
                <X className="h-4 w-4" />
                Close
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="h-10 shrink-0 border-gray-300"
                disabled={!visibleNotes.length || loading || pdfExporting}
                onClick={handleExportPdf}
              >
                {pdfExporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileDown className="h-4 w-4 mr-1" />
                )}
                Export PDF
              </Button>
            </div>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4">
            <p className="text-red-800">{error}</p>
          </div>
        )}

        {loading && (
          <div className="bg-white rounded-lg shadow-sm p-8 space-y-3">
            <Skeleton className="h-8 w-64" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        )}

        {!loading && !error && allNotes.length === 0 && (
          <div className="bg-white rounded-lg shadow-sm p-12 text-center text-gray-600">
            No notes for this period.{" "}
            <button
              type="button"
              onClick={backToStatement}
              className="text-blue-700 underline font-medium"
            >
              Return to Income Statement
            </button>
          </div>
        )}

        {!loading && allNotes.length > 0 && visibleNotes.length === 0 && (
          <div className="bg-white rounded-lg shadow-sm p-12 text-center text-gray-600">
            No data for Note {highlightNoteRef}. Choose another note or{" "}
            <button
              type="button"
              onClick={() => handleNoteFilterChange("")}
              className="text-blue-700 underline font-medium"
            >
              show all notes
            </button>
            .
          </div>
        )}

        {!loading && visibleNotes.length > 0 && (
          <div className="mb-1">
            <BusinessDocumentHeader
              business={activeBusiness}
              title="Notes to the Income Statement"
              numberLabel={`Period: ${moment(fromDate).format("DD/MM/YYYY")} to ${moment(toDate).format("DD/MM/YYYY")}`}
              date={new Date()}
              dateFormat="dddd, DD MMMM YYYY hh:mm A [GMT]Z"
              className="mb-2"
            />
            <IncomeStatementNotesSection
              notes={visibleNotes}
              fromDate={fromDate}
              toDate={toDate}
              currentYearLabel={currentYearLabel}
              exportRef={notesExportRef}
              highlightNoteRef=""
              onAccountClick={openAccountLedger}
            />
          </div>
        )}
      </div>
    </div>
  );
}
