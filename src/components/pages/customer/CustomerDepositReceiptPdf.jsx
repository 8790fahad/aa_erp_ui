import useQuery from "@/hooks/useQuery";
import { useEffect, useState, useRef, useCallback } from "react";
import { useReactToPrint } from "react-to-print";
import { _fetchApi } from "@/redux/actions/api";
import { useSelector } from "react-redux";
import moment from "moment";
import { formatNumber1, toWordsconver } from "@/components/router/utilities";
import { Download, FileSpreadsheet, Printer, X } from "lucide-react";
import {
  downloadElementPdf,
  downloadRowsExcel,
  paymentExcelPayload,
} from "@/utils/documentDownload";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import BusinessDocumentHeader from "@/components/common/BusinessDocumentHeader";
import { printThermalReceipt } from "@/components/pages/sales/ThermalReceipt";
import { formatExpensePaymentMode } from "@/utils/expensePaymentMode";

function formatReceiptPaymentMode(mode) {
  const raw = String(mode || "")
    .trim()
    .toLowerCase();
  if (
    raw === "bank" ||
    raw === "bank transfer" ||
    raw === "transfer"
  ) {
    return "BANK TRANSFER";
  }
  const labeled = formatExpensePaymentMode(mode);
  return labeled && labeled !== "—" ? labeled.toUpperCase() : "N/A";
}

function isDepositReversal(deposit) {
  const ref = String(
    deposit?.invoice_ref || deposit?.reference_number || deposit?.receiptNo || "",
  ).trim();
  if (/^RD[-_]/i.test(ref)) return true;
  const description = String(deposit?.description || "").trim();
  return /^reverse deposit\b/i.test(description);
}

function accountDisplayParts(info, chequeNumber) {
  if (!info && !chequeNumber) return null;
  const names = [info?.bank_name, info?.name]
    .map((value) => String(value || "").trim())
    .filter(Boolean);
  const uniqueNames = [];
  for (const name of names) {
    const lower = name.toLowerCase();
    const covered = uniqueNames.some((existing) => {
      const other = existing.toLowerCase();
      return other === lower || other.includes(lower) || lower.includes(other);
    });
    if (!covered) uniqueNames.push(name);
  }
  const number = String(info?.account_number || "").trim();
  const cashCode =
    info?.kind === "cash" ? String(info?.code || "").trim() : "";
  const codeValue = number || cashCode;
  const codeLabel = /^coa/i.test(codeValue) || info?.kind === "cash" ? "Code" : "Account";
  return {
    title: uniqueNames.join(" "),
    codeLabel,
    codeValue,
    chequeNumber: chequeNumber ? String(chequeNumber).trim() : "",
  };
}

function AccountValue({ info, chequeNumber, fallback = "N/A" }) {
  const parts = accountDisplayParts(info, chequeNumber);
  if (!parts || (!parts.title && !parts.codeValue && !parts.chequeNumber)) {
    return <p className="text-sm font-bold leading-tight">{fallback}</p>;
  }
  return (
    <div className="min-w-0">
      {parts.title ? (
        <p className="text-sm font-bold leading-tight">{parts.title}</p>
      ) : null}
      {parts.codeValue ? (
        <p className="mt-0.5 whitespace-nowrap text-[11px] font-semibold leading-tight">
          {parts.codeLabel}: {parts.codeValue}
        </p>
      ) : null}
      {parts.chequeNumber ? (
        <p className="mt-0.5 text-[11px] font-semibold leading-tight">
          Cheque: {parts.chequeNumber}
        </p>
      ) : null}
    </div>
  );
}

function formatDepositAccountLine(info, chequeNumber) {
  if (!info && !chequeNumber) return "N/A";
  const names = [info?.bank_name, info?.name]
    .map((v) => String(v || "").trim())
    .filter(Boolean);
  const uniqueNames = [];
  for (const name of names) {
    const lower = name.toLowerCase();
    const covered = uniqueNames.some((existing) => {
      const other = existing.toLowerCase();
      return other === lower || other.includes(lower) || lower.includes(other);
    });
    if (!covered) uniqueNames.push(name);
  }
  const bits = [...uniqueNames];
  if (info?.kind === "cash" && info?.code) {
    bits.push(`Code: ${info.code}`);
  }
  if (info?.account_number) {
    const number = String(info.account_number).trim();
    bits.push(/^coa/i.test(number) ? `Code: ${number}` : `Account: ${number}`);
  }
  if (chequeNumber) {
    bits.push(`Cheque Number: ${chequeNumber}`);
  }
  return bits.filter(Boolean).join(" | ") || "N/A";
}

function isCashDepositMode(mode) {
  const m = String(mode || "")
    .toLowerCase()
    .trim();
  return m === "cash" || m === "cash payment";
}

function accountInfoFromBankRow(row, paidThrough) {
  if (!row) return null;
  const name =
    row.account_name || row.bank_name || row.description || row.category || "";
  if (!name && !row.account_number) return null;
  return {
    kind: "bank",
    code: row.account_code || row.head || row.code || paidThrough || null,
    name: name || null,
    account_number: row.account_number || null,
    bank_code: row.bank_code || null,
    bank_name: row.bank_name || null,
  };
}

function findBankAccountRow(list, paidThrough) {
  const id = String(paidThrough || "").trim();
  if (!id || !Array.isArray(list)) return null;
  return (
    list.find((a) => String(a.id) === id) ||
    list.find((a) => String(a.head) === id) ||
    list.find((a) => String(a.account_code) === id) ||
    null
  );
}

function needsClientBankLookup(deposit) {
  if (deposit?.account_info?.name) return false;
  if (!deposit?.bank_account_id) return false;
  return !isCashDepositMode(deposit?.mode_of_payment || deposit?.payment_method);
}

function isCashAccountKind(depositData) {
  const kind = String(depositData?.account_info?.kind || "").toLowerCase();
  if (kind === "cash") return true;
  if (kind === "bank") return false;
  const mode = String(
    depositData?.payment_method || depositData?.mode_of_payment || "",
  )
    .toLowerCase()
    .trim();
  return mode === "cash" || mode === "cash payment";
}

const receiptBwCss = `
  .invoice-bw,
  .invoice-bw *:not(img):not(svg):not(canvas):not(path) {
    background: #fff !important;
    background-color: #fff !important;
    background-image: none !important;
    color: #000 !important;
    box-shadow: none !important;
    text-shadow: none !important;
  }
  .invoice-bw,
  .invoice-bw * {
    border-color: #111 !important;
    -webkit-print-color-adjust: economy !important;
    print-color-adjust: economy !important;
  }
  .invoice-bw img,
  .invoice-bw svg,
  .invoice-bw canvas {
    filter: grayscale(1) contrast(1.2) !important;
  }
`;

function amountInWords(amount) {
  const amountStr = Number(amount || 0).toFixed(2);
  const [nairaPart, koboPart] = amountStr.split(".");
  const nairaWords = toWordsconver(nairaPart)?.toUpperCase() || "";
  const koboWords =
    koboPart && koboPart !== "00" && koboPart !== "0"
      ? toWordsconver(koboPart)?.toUpperCase() || ""
      : null;
  return `${nairaWords} NAIRA${koboWords ? ` AND ${koboWords} KOBO` : ""} ONLY`;
}

function defaultPrintFormat(business) {
  const t = String(business?.default_receipt_type || "pdf")
    .trim()
    .toLowerCase();
  if (t === "a5") return "a5";
  if (t === "terminal") return "thermal";
  return "a4";
}

const tabBtn = (active) =>
  `px-3 py-0.5 text-sm transition-colors ${
    active
      ? "bg-[var(--aa-navy)] text-white"
      : "bg-white text-slate-700 hover:bg-slate-50"
  }`;

const CustomerDepositReceiptHTML = ({
  depositData,
  company,
  receiptRef,
  paperSize = "a4",
  printInColor = false,
}) => {
  const query = useQuery();
  const invoice_ref = query.get("invoice_ref");
  const isA5 = String(paperSize).toLowerCase() === "a5";
  const reversal = isDepositReversal(depositData);
  const receiptTitle = reversal ? "DEPOSIT\nREVERSAL" : "DEPOSIT RECEIPT";
  const amountLabel = reversal ? "Amount reversed" : "Amount deposited";
  const amountValue = Math.abs(
    Number(depositData?.cost || depositData?.amount_paid || 0),
  );
  const companyData = {
    receiptNumber:
      depositData?.invoice_ref ||
      depositData?.reference_number ||
      invoice_ref ||
      "N/A",
    depositDate:
      depositData?.transaction_date || depositData?.date || new Date(),
  };

  return (
    <div
      ref={receiptRef}
      className={`${
        isA5 ? "max-w-[148mm]" : "max-w-5xl"
      } mx-auto bg-white shadow-sm receipt-container border border-gray-200${
        printInColor ? "" : " invoice-bw"
      }`}
      style={isA5 ? { width: "148mm" } : undefined}
    >
      <div className={isA5 ? "p-0.5" : "p-1"}>
        <BusinessDocumentHeader
          business={company}
          forcePrintInColor={printInColor}
          title={receiptTitle}
          numberLabel={`No: ${companyData.receiptNumber}`}
          date={companyData.depositDate}
          compact={isA5}
        />
        {/* Customer Information */}
        {depositData?.fullname && (
          <div className="grid gap-1 mb-1">
            <div className="bg-blue-50 border border-blue-200 p-1">
              <h6 className="text-xs font-semibold text-blue-800 mb-1 uppercase tracking-wide">
                Customer
              </h6>
              <div className="text-xs text-gray-700 leading-relaxed">
                <div className="flex justify-between items-center">
                  <div className="flex flex-wrap">
                    <span className="font-semibold text-gray-600">Name:</span>{" "}
                    <span className="text-gray-900">
                      {depositData.fullname || "N/A"}
                    </span>{" "}
                    {depositData?.customerNo && (
                      <>
                        <span className="text-gray-400 mx-1">|</span>
                        <span className="font-semibold text-gray-600">
                          Code:
                        </span>{" "}
                        <span className="text-gray-900">
                          {depositData.customerNo}
                        </span>
                      </>
                    )}
                    {depositData?.address && (
                      <>
                        <span className="text-gray-400 mx-1">|</span>
                        <span className="font-semibold text-gray-600">
                          Address:
                        </span>{" "}
                        <span className="text-gray-900">
                          {depositData.address}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center ml-4">
                    <span className="font-semibold text-gray-600">
                      {reversal ? "Deposit balance:" : "Balance:"}
                    </span>{" "}
                    <span
                      className={`font-bold ml-1 ${
                        parseFloat(depositData?.outstanding_balance || 0) < 0
                          ? "text-red-600"
                          : "text-gray-900"
                      }`}
                    >
                      ₦
                      {formatNumber1(
                        Math.abs(depositData?.outstanding_balance || 0)
                      )}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
        {/* Payment Details */}
        <div className="mb-1">
          <h3 className="text-xs font-bold text-gray-800 mb-2 uppercase tracking-wide">
            Payment Details
          </h3>
          <div className={`border border-blue-200 bg-blue-50 ${isA5 ? "p-1.5" : "p-2"}`}>
            {Array.isArray(depositData?.payment_legs) &&
            depositData.payment_legs.length > 1 ? (
              <div className="space-y-2">
                {depositData.payment_legs.map((leg, idx) => (
                  <div
                    key={`${leg.mode_of_payment || "leg"}-${idx}`}
                    className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-2"
                  >
                    <div className="min-w-0">
                      <p className="mb-1 text-[11px] font-semibold text-gray-600">
                        Mode of Payment
                      </p>
                      <div className="border border-gray-400 bg-white px-2 py-1.5">
                        <p className="text-sm font-bold leading-tight text-gray-900">
                          {formatReceiptPaymentMode(leg.mode_of_payment)}
                          {leg.amount
                            ? ` · ₦${formatNumber1(leg.amount)}`
                            : ""}
                        </p>
                      </div>
                    </div>
                    <div className="min-w-0">
                      <p className="mb-1 text-[11px] font-semibold text-gray-600">
                        {String(leg.account_info?.kind || "").toLowerCase() ===
                        "cash"
                          ? "Cash Head"
                          : "Account / Bank"}
                      </p>
                      <div className="border border-gray-400 bg-white px-2 py-1.5 text-gray-900">
                        <AccountValue
                          info={leg.account_info}
                          chequeNumber={
                            idx === 0 ? depositData?.cheque_number : null
                          }
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] items-stretch gap-2">
                <div className="flex min-w-0 flex-col">
                  <p className="mb-1 text-[11px] font-semibold text-gray-600">
                    Mode of Payment
                  </p>
                  <div className="flex flex-1 items-center border border-gray-400 bg-white px-2 py-1.5">
                    <p className="text-sm font-bold leading-tight text-gray-900">
                      {formatReceiptPaymentMode(
                        depositData?.payment_method ||
                          depositData?.mode_of_payment,
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex min-w-0 flex-col">
                  <p className="mb-1 text-[11px] font-semibold text-gray-600">
                    {isCashAccountKind(depositData)
                      ? reversal
                        ? "Paid from"
                        : "Cash Head"
                      : reversal
                        ? "Paid from"
                        : "Account / Bank"}
                  </p>
                  <div className="flex flex-1 items-center border border-gray-400 bg-white px-2 py-1.5 text-gray-900">
                    <AccountValue
                      info={depositData?.account_info}
                      chequeNumber={depositData?.cheque_number}
                      fallback={depositData?.bank_name || "N/A"}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
        {/* Deposit Summary */}

        <div className={isA5 ? "mb-0.5 mt-2" : "mb-1 mt-3"}>
          <h3
            className={`font-bold text-gray-800 uppercase tracking-wide ${
              isA5 ? "text-[10px] mb-1" : "text-xs mb-1"
            }`}
          >
            {reversal ? "Reversal summary" : "Deposit summary"}
          </h3>
          <div
            className={`rounded-md border-2 ${
              reversal
                ? "border-rose-300 bg-rose-50"
                : "border-green-300 bg-gradient-to-r from-green-50 to-emerald-50"
            } ${isA5 ? "px-2 py-1" : "px-3 py-1.5"}`}
          >
            <div className="text-center">
              <p
                className={`text-gray-600 uppercase tracking-wide font-semibold ${
                  isA5 ? "text-[10px] mb-0" : "text-xs mb-0.5"
                }`}
              >
                {amountLabel}
              </p>
              <p
                className={`font-bold ${
                  reversal ? "text-rose-700" : "text-green-700"
                } ${isA5 ? "text-lg leading-tight" : "text-2xl leading-tight"}`}
              >
                ₦{formatNumber1(amountValue)}
              </p>
              <p
                className={`break-normal text-gray-700 italic ${
                  reversal ? "border-rose-200" : "border-green-200"
                } border-t ${
                  isA5 ? "text-[10px] pt-0.5 mt-0.5" : "text-xs pt-1 mt-1"
                }`}
              >
                {amountInWords(amountValue)}
              </p>
            </div>
          </div>
        </div>
        <div
          className={`grid grid-cols-2 gap-2 ${isA5 ? "mb-0.5 mt-1" : "mb-1 mt-2"}`}
        >
          <div
            className={`bg-yellow-50 border border-yellow-300 ${
              isA5 ? "p-1" : "p-3"
            }`}
          >
            <p
              className={`font-bold text-yellow-900 border-b border-yellow-200 pb-1 ${
                isA5 ? "text-[10px] mb-1" : "text-xs mb-2"
              }`}
            >
              NOTES / NARRATION
            </p>
            <p
              className={`${isA5 ? "text-[10px]" : "text-xs"} text-yellow-800 leading-relaxed`}
            >
              {depositData?.description || "Customer payment"}
            </p>
          </div>
          <div
            className={`bg-blue-50 border border-blue-200 ${
              isA5 ? "p-1" : "p-1.5"
            }`}
          >
            <h6
              className={`font-bold text-gray-800 border-b border-blue-300 pb-1 ${
                isA5 ? "text-[10px] mb-1" : "text-xs mb-2"
              }`}
            >
              Prepared Details
            </h6>
            <p
              className={`${isA5 ? "text-[10px]" : "text-xs"} mb-1.5 text-gray-700`}
            >
              <span className="font-semibold">Prepared By:</span>{" "}
              {depositData?.createdBy?.name ||
                (depositData?.firstname && depositData?.lastname
                  ? `${depositData.firstname} ${depositData.lastname}`
                  : depositData?.created_by || "—")}
              {depositData?.createdBy?.id
                ? ` (${depositData.createdBy.id})`
                : ""}
            </p>
            {depositData?.createdBy?.signature ? (
              <div className="flex flex-col items-center gap-1 my-1">
                <img
                  src={depositData.createdBy.signature}
                  alt="Prepared by signature"
                  className={`${isA5 ? "h-8" : "h-10"} object-contain`}
                />
                <span className="text-[0.65rem] text-gray-500 uppercase tracking-wide">
                  Signature
                </span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1 my-1">
                <div
                  className={`${isA5 ? "h-8" : "h-10"} w-full border-b border-blue-300`}
                />
                <span className="text-[0.65rem] text-gray-500 uppercase tracking-wide">
                  Signature
                </span>
              </div>
            )}
            <p className="mt-1 text-xs font-bold text-center text-blue-800 py-1 bg-blue-100 rounded">
              FOR {company?.business_name || "COMPANY"}
            </p>
          </div>
        </div>

        <div
          className={`border-t border-dashed border-slate-300 ${
            isA5 ? "mt-1 px-1 py-1" : "mt-2 px-1.5 py-1.5"
          }`}
        >
          <p
            className={`${isA5 ? "text-[9px] leading-snug" : "text-[11px] leading-snug"} text-center italic text-slate-600`}
          >
            {reversal
              ? "This receipt confirms a deposit paid back to the customer."
              : "Thank you for doing business with us."}
          </p>
          <p
            className={`${isA5 ? "text-[8px] leading-snug mt-0.5" : "text-[9px] leading-snug mt-1"} text-center text-slate-400`}
          >
            This solution is powered by Nexifour Limited
          </p>
        </div>
      </div>
    </div>
  );
};

function ThermalDepositReceipt({ depositData, company }) {
  const receiptNo =
    depositData?.invoice_ref ||
    depositData?.reference_number ||
    "N/A";
  const reversal = isDepositReversal(depositData);
  const amount = Math.abs(
    Number(depositData?.cost || depositData?.amount_paid || 0),
  );
  const mode = formatReceiptPaymentMode(
    depositData?.payment_method || depositData?.mode_of_payment,
  );
  const account = formatDepositAccountLine(
    depositData?.account_info,
    depositData?.cheque_number,
  );

  return (
    <div className="flex justify-center">
      <style>{`
        .thermal-receipt-root.thermal-receipt-preview {
          display: block;
          width: 80mm;
          max-width: 80mm;
          margin: 0 auto;
          padding: 1mm 1mm 0;
          font-family: "Courier New", Courier, monospace;
          font-size: 15px;
          font-weight: 400;
          line-height: 1.25;
          color: #000;
          background: #fff;
          box-sizing: border-box;
        }
        .thermal-receipt-root .tr-center { text-align: center; }
        .thermal-receipt-root .tr-bold { font-weight: 700; }
        .thermal-receipt-root .tr-muted { font-size: 12px; opacity: 0.9; }
        .thermal-receipt-root .tr-divider {
          border-top: 1px dashed #000;
          margin: 6px 0;
        }
        .thermal-receipt-root .tr-row {
          display: flex;
          justify-content: space-between;
          gap: 8px;
        }
        .thermal-receipt-root .tr-total {
          margin-top: 4px;
          font-size: 16px;
          font-weight: 700;
        }
        .thermal-receipt-root .tr-business-name { font-size: 16px; }
      `}</style>
      <div className="rounded-lg border border-gray-200 bg-white shadow-lg overflow-hidden w-[80mm]">
        <div className="no-print border-b border-gray-100 bg-gray-50 px-3 py-1 text-center">
          <span className="text-xs font-medium uppercase tracking-wide text-gray-500">
            {reversal ? "80mm · Deposit reversal" : "80mm · Deposit receipt"}
          </span>
        </div>
        <div className="thermal-receipt-root thermal-receipt-preview">
          <div className="tr-center tr-bold tr-business-name">
            {company?.business_name || "Receipt"}
          </div>
          {company?.business_address ? (
            <div className="tr-center tr-muted">{company.business_address}</div>
          ) : null}
          {company?.business_phone ? (
            <div className="tr-center tr-muted">
              Tel: {company.business_phone}
            </div>
          ) : null}
          <div className="tr-divider" />
          <div className="tr-center tr-bold">
            {reversal ? "DEPOSIT REVERSAL" : "DEPOSIT RECEIPT"}
          </div>
          <div>No: {receiptNo}</div>
          <div>
            Date:{" "}
            {moment(
              depositData?.transaction_date || depositData?.date || new Date(),
            ).format("DD/MM/YYYY HH:mm")}
          </div>
          <div className="tr-divider" />
          <div className="tr-bold">Customer</div>
          <div>{depositData?.fullname || "—"}</div>
          {depositData?.customerNo ? (
            <div>{depositData.customerNo}</div>
          ) : null}
          <div className="tr-divider" />
          <div className="tr-row">
            <span>Mode</span>
            <span>{mode}</span>
          </div>
          {account && account !== "N/A" ? (
            <div className="tr-row">
              <span>Account</span>
              <span>{account}</span>
            </div>
          ) : null}
          <div className="tr-row tr-total">
            <span>{reversal ? "Reversed" : "Amount"}</span>
            <span>₦{formatNumber1(amount)}</span>
          </div>
          <div className="tr-muted" style={{ marginTop: 4 }}>
            {amountInWords(amount)}
          </div>
          {depositData?.description ? (
            <>
              <div className="tr-divider" />
              <div className="tr-muted">{depositData.description}</div>
            </>
          ) : null}
          <div className="tr-divider" />
          <div className="tr-center tr-muted">Thank you</div>
          <div className="tr-center tr-muted">
            {depositData?.createdBy?.name || ""}
          </div>
        </div>
      </div>
    </div>
  );
}

const CustomerDepositReceiptPdf = () => {
  const { activeBusiness } = useSelector((state) => state.auth);
  const query = useQuery();
  const invoice_ref = query.get("invoice_ref");
  const customer_no = query.get("customer_no");
  const [depositData, setDepositData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [printInColor, setPrintInColor] = useState(() =>
    Boolean(activeBusiness?.sales_invoice_print_in_color),
  );
  useEffect(() => {
    setPrintInColor(Boolean(activeBusiness?.sales_invoice_print_in_color));
  }, [activeBusiness?.sales_invoice_print_in_color]);
  const [printFormat, setPrintFormat] = useState(() =>
    defaultPrintFormat(activeBusiness),
  );
  const receiptRef = useRef(null);
  const downloadRootRef = useRef(null);
  const didDownloadRef = useRef(false);
  const navigate = useNavigate();
  const downloadParam = String(query.get("download") || "")
    .trim()
    .toLowerCase();
  const isA5 = printFormat === "a5";
  const isThermal = printFormat === "thermal";

  useEffect(() => {
    if (invoice_ref && customer_no && activeBusiness?.id) {
      let cancelled = false;
      setLoading(true);
      _fetchApi(
        `/api/v1/get-customer-deposit/${customer_no}/${activeBusiness.id}/${invoice_ref}`,
        (data) => {
          if (cancelled) return;
          if (!data.success) {
            setLoading(false);
            toast.error(data.message || "Error fetching deposit receipt");
            return;
          }
          const merged = {
            ...data.data,
            fullname: data.customer?.fullname || data.data?.fullname,
            customerNo: data.customer?.customerNo || data.data?.customerNo,
            address: data.customer?.address || data.data?.address,
            outstanding_balance: data.outstanding_balance,
            business_name: data.business_name,
            business_address: data.business_address,
            business_phone: data.business_phone,
            invoice_ref: data.invoice_ref,
          };
          if (!needsClientBankLookup(merged)) {
            setDepositData(merged);
            setLoading(false);
            return;
          }
          _fetchApi(
            `/api/get/bank-accounts?facilityId=${activeBusiness.id}`,
            (bankResp) => {
              if (cancelled) return;
              const row = findBankAccountRow(
                bankResp?.results || [],
                merged.bank_account_id,
              );
              const info = accountInfoFromBankRow(row, merged.bank_account_id);
              setDepositData(
                info ? { ...merged, account_info: info } : merged,
              );
              setLoading(false);
            },
            () => {
              if (cancelled) return;
              setDepositData(merged);
              setLoading(false);
            },
          );
        },
        (err) => {
          if (cancelled) return;
          setLoading(false);
          console.error("Error fetching deposit receipt:", err);
          toast.error("Error fetching deposit receipt");
        },
      );
      return () => {
        cancelled = true;
      };
    }
    setLoading(false);
    return undefined;
  }, [invoice_ref, customer_no, activeBusiness?.id]);

  const handleReactToPrint = useReactToPrint({
    contentRef: receiptRef,
    documentTitle: `${
      isDepositReversal(depositData) ? "Deposit-Reversal" : "Deposit-Receipt"
    }-${invoice_ref || "N/A"}`,
    pageStyle: `
      @page {
        size: ${isA5 ? "A5" : "A4"} portrait;
        margin: ${isA5 ? "6mm" : "0"} !important;
      }
      html, body {
        width: ${isA5 ? "148mm" : "210mm"};
        min-height: ${isA5 ? "210mm" : "297mm"};
        margin: 0 !important;
        padding: 0 !important;
        background: #fff !important;
        print-color-adjust: ${printInColor ? "exact" : "economy"};
        -webkit-print-color-adjust: ${printInColor ? "exact" : "economy"};
      }
      .receipt-container {
        width: ${isA5 ? "148mm" : "210mm"} !important;
        margin: 0 auto !important;
        padding: 0 !important;
        box-shadow: none !important;
        border: none !important;
        background: #fff !important;
      }
      .border-dashed { border-style: dashed !important; }
      .no-print { display: none !important; }
      ${printInColor ? "" : receiptBwCss}
    `,
    onBeforeGetContent: () => {
      return new Promise((resolve) => {
        if (!receiptRef.current) {
          toast.error("Receipt content is not ready to print yet.");
          resolve();
          return;
        }
        setTimeout(() => {
          resolve();
        }, 100);
      });
    },
    onPrintError: (error) => {
      console.error("Print failed:", error);
      toast.error("Unable to print receipt. Please try again.");
    },
  });

  const handleDownloadPdf = useCallback(async () => {
    const el =
      downloadRootRef.current?.querySelector(".receipt-container") ||
      downloadRootRef.current?.querySelector(".thermal-receipt-root") ||
      receiptRef.current;
    try {
      await downloadElementPdf(el, `${invoice_ref || "payment"}.pdf`);
    } catch (error) {
      console.error("PDF download failed:", error);
      toast.error("Could not download PDF");
    }
  }, [invoice_ref]);

  const handleDownloadExcel = useCallback(async () => {
    try {
      await downloadRowsExcel(paymentExcelPayload(depositData, invoice_ref));
    } catch (error) {
      console.error("Excel download failed:", error);
      toast.error("Could not download Excel");
    }
  }, [depositData, invoice_ref]);

  useEffect(() => {
    if (!downloadParam || loading || !depositData || didDownloadRef.current) {
      return undefined;
    }
    didDownloadRef.current = true;
    if (downloadParam === "excel") {
      handleDownloadExcel();
      return undefined;
    }
    if (downloadParam === "pdf") {
      const timer = setTimeout(() => {
        handleDownloadPdf();
      }, 500);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [
    depositData,
    downloadParam,
    handleDownloadExcel,
    handleDownloadPdf,
    loading,
  ]);

  const handlePrint = useCallback(() => {
    if (isThermal) {
      printThermalReceipt();
      return;
    }
    if (!receiptRef.current) {
      toast.error("Receipt content is not ready to print yet.");
      return;
    }

    try {
      handleReactToPrint();
    } catch (error) {
      console.error("Print error:", error);
      toast.error("Unable to print receipt. Please try again.");
    }
  }, [handleReactToPrint, isThermal]);

  const renderSkeletonFrame = () => (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="flex justify-between items-center mb-3">
          <div className="h-8 w-20 bg-gray-200 animate-pulse rounded" />
          <div className="h-8 w-20 bg-gray-200 animate-pulse rounded" />
        </div>
        <div className="bg-white border border-gray-200 rounded-lg shadow-sm">
          <div className="bg-[var(--aa-doc-header,var(--aa-navy,#1a2d5e))] p-4 space-y-3">
            <div className="h-8 bg-blue-800/50 animate-pulse rounded w-3/4" />
            <div className="h-4 bg-blue-800/50 animate-pulse rounded w-1/2" />
          </div>
          <div className="p-4 space-y-3">
            <div className="h-6 bg-gray-200 animate-pulse rounded w-1/2" />
            {[...Array(3)].map((_, idx) => (
              <div
                key={idx}
                className="h-12 bg-gray-200 animate-pulse rounded"
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  if (loading) {
    return renderSkeletonFrame();
  }

  if (!depositData) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="bg-white shadow-sm border-b border-gray-200 p-4 mb-4">
          <button
            onClick={() => navigate(-1)}
            className="px-3 py-0.5 text-sm bg-red-600 text-white rounded flex items-center gap-1 hover:bg-gray-700 transition-colors"
          >
            <X size={14} /> Cancel
          </button>
        </div>
        <div className="max-w-5xl mx-auto p-8">
          <p className="text-center text-gray-500">
            No deposit receipt data found
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <style>{`
        @media print {
          .no-print { display: none !important; }
          .receipt-container { padding: 0px; box-shadow: none; }
          @page {
            margin: ${isA5 ? "6mm" : "0"};
            size: ${isA5 ? "A5" : "A4"} portrait;
          }
          body {
            print-color-adjust: ${printInColor ? "exact" : "economy"};
            -webkit-print-color-adjust: ${printInColor ? "exact" : "economy"};
          }
          .border-dashed {
            border-style: dashed !important;
          }
        }
        ${printInColor ? "" : receiptBwCss}
      `}</style>

      <div className="max-w-5xl mx-auto mb-3 flex flex-wrap gap-2 items-center justify-between no-print">
        <button
          onClick={() => navigate(-1)}
          className="px-3 py-0.5 text-sm bg-red-600 text-white rounded flex items-center gap-1 hover:bg-gray-700 transition-colors"
        >
          <X size={14} /> Cancel
        </button>
        <div className="flex flex-wrap gap-2 ml-auto items-center">
          {!isThermal ? (
            <div
              className="inline-flex rounded-md border border-slate-300 overflow-hidden bg-white"
              role="tablist"
              aria-label="Print color"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!printInColor}
                onClick={() => setPrintInColor(false)}
                className={tabBtn(!printInColor)}
              >
                Black and white
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={printInColor}
                onClick={() => setPrintInColor(true)}
                className={`${tabBtn(printInColor)} border-l border-slate-300`}
              >
                Color
              </button>
            </div>
          ) : null}
          <div
            className="inline-flex rounded-md border border-slate-300 overflow-hidden bg-white"
            role="tablist"
            aria-label="Paper size"
          >
            <button
              type="button"
              role="tab"
              aria-selected={printFormat === "a4"}
              onClick={() => setPrintFormat("a4")}
              className={tabBtn(printFormat === "a4")}
            >
              A4
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={printFormat === "a5"}
              onClick={() => setPrintFormat("a5")}
              className={`${tabBtn(printFormat === "a5")} border-l border-slate-300`}
            >
              A5
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isThermal}
              onClick={() => setPrintFormat("thermal")}
              className={`${tabBtn(isThermal)} border-l border-slate-300`}
            >
              Thermal
            </button>
          </div>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="px-3 py-0.5 text-sm bg-white text-[var(--aa-navy)] border border-[var(--aa-navy)] rounded flex items-center gap-1 hover:bg-slate-50 transition-colors"
          >
            <Download size={14} /> PDF
          </button>
          <button
            type="button"
            onClick={handleDownloadExcel}
            className="px-3 py-0.5 text-sm bg-white text-emerald-800 border border-emerald-700 rounded flex items-center gap-1 hover:bg-emerald-50 transition-colors"
          >
            <FileSpreadsheet size={14} /> Excel
          </button>
          <button
            onClick={handlePrint}
            className="px-3 py-0.5 text-sm bg-[var(--aa-navy)] text-white rounded flex items-center gap-1 hover:bg-blue-700 transition-colors"
          >
            <Printer size={14} /> Print
            {isThermal ? " (Thermal)" : isA5 ? " (A5)" : " (A4)"}
          </button>
        </div>
      </div>

      <div ref={downloadRootRef}>
        {isThermal ? (
          <ThermalDepositReceipt
            depositData={depositData}
            company={activeBusiness}
          />
        ) : (
          <CustomerDepositReceiptHTML
            depositData={depositData}
            company={activeBusiness}
            receiptRef={receiptRef}
            paperSize={printFormat}
            printInColor={printInColor}
          />
        )}
      </div>
    </div>
  );
};

export default CustomerDepositReceiptPdf;
