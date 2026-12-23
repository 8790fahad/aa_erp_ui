import { useNavigate } from "react-router-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import CreditSaleInvoiceImproved from "./CreditSaleInvoiceImproved";
import ThermalReceipt, {
  printThermalReceipt,
  printAllThermalReceipts,
} from "./ThermalReceipt";
import ThermalDeliveryOrder, {
  printThermalDeliveryOrder,
} from "./ThermalDeliveryOrder";
import useQuery from "@/hooks/useQuery";
import { useSelector } from "react-redux";
import { _fetchApi, _postApi } from "@/redux/actions/api";
import { Button } from "reactstrap";
import { Download, FileSpreadsheet, Printer } from "lucide-react";
import {
  downloadElementPdf,
  downloadRowsExcel,
  invoiceExcelPayload,
} from "@/utils/documentDownload";

/** Prefer live facility phone/address/logo over a stale invoice snapshot. */
function resolvePrintBusiness(invoiceBusiness, activeBusiness, facilityId) {
  if (invoiceBusiness?.business_name) {
    return {
      ...invoiceBusiness,
      id: invoiceBusiness.id || facilityId || activeBusiness?.id,
      business_phone:
        activeBusiness?.business_phone || invoiceBusiness.business_phone,
      business_address:
        activeBusiness?.business_address || invoiceBusiness.business_address,
      business_logo:
        invoiceBusiness.business_logo || activeBusiness?.business_logo || null,
    };
  }
  return activeBusiness;
}

function filterPackLines(lines, lineId, productId) {
  if (!Array.isArray(lines) || !lines.length) return lines || null;
  if (lineId) {
    const byId = lines.filter((line) => String(line.id) === String(lineId));
    if (byId.length) return byId;
  }
  if (productId) {
    const byProduct = lines.filter(
      (line) => String(line.product_id || "") === String(productId),
    );
    if (byProduct.length) return byProduct.slice(0, 1);
  }
  return lines;
}

function buildBranchInvoiceView(
  invoiceData,
  branchIdFilter,
  packCode,
  branchName = null,
  packLines = null,
) {
  if (!invoiceData) return null;

  let items = Array.isArray(invoiceData.items) ? [...invoiceData.items] : [];
  const filterBid = parseInt(branchIdFilter, 10);
  const lines = Array.isArray(packLines) ? packLines : null;
  const hasPackLines = Boolean(lines?.length);

  if (hasPackLines) {
    const remaining = [...items];
    items = lines.map((line) => {
      const pid = String(line.product_id || "").trim();
      const name = String(line.item_name || "").trim().toLowerCase();
      const qty = Number(line.qty || 0);
      const idx = remaining.findIndex((it) => {
        const sku = String(it.link_id || it.sku || it.item_code || "").trim();
        if (pid && sku && sku === pid) return true;
        const desc = String(it.description || it.item_name || "")
          .trim()
          .toLowerCase();
        return Boolean(name && desc && desc === name);
      });
      if (idx >= 0) {
        const [match] = remaining.splice(idx, 1);
        const baseQty = Number(match.quantity ?? match.qty ?? 1) || 1;
        const unitAmount =
          match.amount != null
            ? Number(match.amount) / baseQty
            : Number(match.price || match.unit_price || 0);
        return {
          ...match,
          quantity: qty,
          qty,
          amount: unitAmount * qty,
          branch_id: Number.isFinite(filterBid) ? filterBid : match.branch_id,
          branchId: Number.isFinite(filterBid) ? filterBid : match.branchId,
        };
      }
      return {
        description: line.item_name || line.product_id || "Item",
        link_id: line.product_id,
        type: "sales",
        quantity: qty,
        qty,
        amount: 0,
        price: 0,
        branch_id: Number.isFinite(filterBid) ? filterBid : 0,
        branchId: Number.isFinite(filterBid) ? filterBid : 0,
      };
    });
  } else {
    const hasBranchMeta = items.some(
      (it) => it.branch_id != null || it.branchId != null,
    );
    const isBranchPack = Number.isFinite(filterBid) && hasBranchMeta;

    if (Number.isFinite(filterBid) && isBranchPack) {
      items = items.filter((it) => {
        const bid = parseInt(it.branch_id ?? it.branchId, 10);
        return Number.isFinite(bid) && bid === filterBid;
      });
    }
  }

  const taxes = Array.isArray(invoiceData.taxes) ? invoiceData.taxes : [];
  const discounts = Array.isArray(invoiceData.discounts)
    ? invoiceData.discounts
    : [];
  const packSubtotal = items.reduce((sum, item) => {
    const qty = Number(
      item.quantity_sold ?? item.quantity ?? item.qty ?? 0,
    );
    const line =
      item.amount != null
        ? Number(item.amount)
        : Number(item.selling_price || item.price || 0) * qty;
    return sum + (Number.isFinite(line) ? line : 0);
  }, 0);
  const fullSubtotal = Number(
    invoiceData.subtotal ??
      (Array.isArray(invoiceData.items)
        ? invoiceData.items.reduce((sum, item) => {
            const qty = Number(
              item.quantity_sold ?? item.quantity ?? item.qty ?? 0,
            );
            const line =
              item.amount != null
                ? Number(item.amount)
                : Number(item.selling_price || item.price || 0) * qty;
            return sum + (Number.isFinite(line) ? line : 0);
          }, 0)
        : 0),
  );
  const usePackTotals =
    (hasPackLines || (Number.isFinite(filterBid) && items.length > 0)) &&
    (hasPackLines ||
      items.some((it) => it.branch_id != null || it.branchId != null));

  // Keep VAT/discount on branch packs — scale by pack share of the sale
  const packRatio =
    usePackTotals && fullSubtotal > 0
      ? Math.min(1, Math.max(0, packSubtotal / fullSubtotal))
      : 1;
  const fullTax = Number(invoiceData.totalTax ?? 0);
  const fullDiscount = Number(
    invoiceData.discountAmount ?? invoiceData.discount_amount ?? 0,
  );
  const packTaxes = usePackTotals
    ? taxes.map((tax) => {
        const amount = Number(tax.amount || tax.cost || 0) * packRatio;
        return { ...tax, amount, cost: amount };
      })
    : taxes;
  const packTaxTotal = usePackTotals
    ? packTaxes.reduce((sum, tax) => sum + Number(tax.amount || 0), 0)
    : fullTax;
  const packDiscountTotal = usePackTotals
    ? fullDiscount * packRatio
    : fullDiscount;
  const packGrandTotal = usePackTotals
    ? packSubtotal + packTaxTotal - packDiscountTotal
    : Number(invoiceData.totalAmount ?? invoiceData.total_amount ?? 0);

  return {
    ...invoiceData,
    items: items.map((item) => {
      // Invoice UI reads quantity_sold — pack mapping may only set qty/quantity
      const qty = Number(
        item.quantity_sold ?? item.quantity ?? item.qty ?? 0,
      );
      return {
        ...item,
        quantity_sold: qty || Number(item.quantity_sold) || 0,
      };
    }),
    deliveryItems: usePackTotals ? items : invoiceData.deliveryItems || items,
    taxes: packTaxes,
    discounts: usePackTotals
      ? packDiscountTotal > 0
        ? discounts.map((d) => ({
            ...d,
            amount: Number(d.amount || 0) * packRatio,
          }))
        : []
      : discounts,
    discount: usePackTotals
      ? packDiscountTotal > 0
        ? {
            ...(invoiceData.discount || discounts[0] || {}),
            amount: packDiscountTotal,
            value: packDiscountTotal,
            discount_type: "Fixed",
            type: "fixed",
          }
        : null
      : invoiceData.discount || discounts[0] || null,
    business: invoiceData.business || {},
    customer: invoiceData.customer || {},
    customerCopyEnabled: false,
    customerCopyPrices: {},
    customerCopyTaxes: packTaxes,
    customerCopyDiscount: null,
    customerCopyItems: [],
    subtotal: usePackTotals ? packSubtotal : Number(invoiceData.subtotal ?? 0),
    totalTax: usePackTotals ? packTaxTotal : fullTax,
    totalAmount: usePackTotals
      ? packGrandTotal
      : Number(invoiceData.totalAmount ?? invoiceData.total_amount ?? 0),
    discountAmount: usePackTotals ? packDiscountTotal : fullDiscount,
    discount_amount: usePackTotals ? packDiscountTotal : fullDiscount,
    pack_code: packCode || null,
    branch_pack_id: Number.isFinite(filterBid) ? filterBid : null,
    branch_name: branchName || null,
    warehouse: branchName || invoiceData.warehouse || null,
    warehouse_name: branchName || invoiceData.warehouse_name || null,
    mode_of_payment:
      invoiceData.mode_of_payment ||
      invoiceData.transaction?.mode_of_payment ||
      null,
    amount_paid:
      invoiceData.amount_paid ?? invoiceData.transaction?.amount_paid ?? 0,
    cash_paid:
      invoiceData.cash_paid ?? invoiceData.transaction?.cash_paid ?? 0,
    transfer_paid:
      invoiceData.transfer_paid ?? invoiceData.transaction?.transfer_paid ?? 0,
    card_paid:
      invoiceData.card_paid ?? invoiceData.transaction?.card_paid ?? 0,
    transfer_banks:
      invoiceData.transfer_banks ||
      invoiceData.transaction?.transfer_banks ||
      [],
    card_accounts:
      invoiceData.card_accounts ||
      invoiceData.transaction?.card_accounts ||
      [],
    payment_breakdown:
      invoiceData.payment_breakdown ||
      invoiceData.transaction?.payment_breakdown ||
      [],
    invoice_total_amount: Number(
      invoiceData.totalAmount ?? invoiceData.total_amount ?? 0,
    ),
    workflow_status: invoiceData.workflow_status || null,
  };
}

function buildDividedTestInvoiceView(invoiceData, divisor) {
  const n = Number(divisor);
  if (!invoiceData || !Number.isFinite(n) || n <= 1) return invoiceData;

  const divided = (value) => {
    const amount = Number(value);
    return Number.isFinite(amount)
      ? Number((amount / n).toFixed(2))
      : value;
  };
  const divideFields = (record, fields) => {
    if (!record || typeof record !== "object") return record;
    const next = { ...record };
    fields.forEach((field) => {
      if (next[field] !== undefined && next[field] !== null) {
        next[field] = divided(next[field]);
      }
    });
    return next;
  };
  const moneyFields = [
    "amount",
    "selling_price",
    "price",
    "unit_price",
    "cost",
    "cost_price",
    "tax_amount",
    "discount",
    "discount_amount",
    "discountAmount",
    "subtotal",
    "totalTax",
    "total_tax",
    "totalAmount",
    "total_amount",
    "invoice_total_amount",
    "amount_paid",
    "paid_amount",
    "cash_paid",
    "transfer_paid",
    "card_paid",
    "credit_paid",
    "deposit_paid",
    "balance",
  ];
  const originalReference =
    invoiceData.transaction?.reference ||
    invoiceData.sale_code ||
    invoiceData.invoice_ref ||
    "INVOICE";
  const testReference = `${originalReference}`;

  return {
    ...divideFields(invoiceData, moneyFields),
    transaction: invoiceData.transaction
      ? {
          ...divideFields(invoiceData.transaction, moneyFields),
          reference: testReference,
        }
      : { reference: testReference },
    items: (invoiceData.items || []).map((item) =>
      divideFields(item, moneyFields),
    ),
    deliveryItems: (invoiceData.deliveryItems || []).map((item) =>
      divideFields(item, moneyFields),
    ),
    taxes: (invoiceData.taxes || []).map((tax) =>
      divideFields(tax, ["amount", "cost", "tax_amount"]),
    ),
    discounts: (invoiceData.discounts || []).map((discount) =>
      divideFields(discount, ["amount", "cost", "value"]),
    ),
    discount: invoiceData.discount
      ? divideFields(invoiceData.discount, ["amount", "cost", "value"])
      : invoiceData.discount,
    payment_breakdown: (invoiceData.payment_breakdown || []).map((payment) =>
      divideFields(payment, ["amount"]),
    ),
    customPricing: false,
    customPrices: {},
    is_vat_test_copy: true,
    test_copy_divisor: n,
    original_invoice_reference: originalReference,
  };
}

function InvoicePreview() {
  const navigate = useNavigate();
  const query = useQuery();
  const saleCode = query.get("sale_code");
  const customerNo = query.get("customer_no") || "";
  const saleCodesRaw = query.get("sale_codes") || "";
  const uniqueSaleCodes = [
    ...new Set(
      [
        ...(saleCodesRaw ? saleCodesRaw.split(",") : []),
        ...(saleCode ? [saleCode] : []),
      ]
        .map((value) => String(value || "").trim())
        .filter(Boolean),
    ),
  ];
  const isInvoiceBatch = uniqueSaleCodes.length > 1;
  const previewSaleCode = uniqueSaleCodes[0] || "";
  const branchIdFilter = query.get("branch_id");
  const packCode = query.get("pack_code");
  const branchNameParam = query.get("branch_name");
  const productIdFilter = query.get("product_id");
  const lineIdFilter = query.get("line_id");
  const printAll = query.get("print_all") === "1" || query.get("print_all") === "true";
  const downloadParam = String(query.get("download") || "")
    .trim()
    .toLowerCase();
  const didDownloadRef = useRef(false);
  const autoPrint = query.get("auto_print") === "1" || query.get("auto_print") === "true";
  const reprintFromList =
    query.get("reprint") === "1" || query.get("reprint") === "true";
  const vatTestDivisor = Number(query.get("vat_test_divisor") || 0);
  const forceThermal =
    query.get("thermal") === "1" ||
    query.get("thermal") === "true" ||
    query.get("receipt") === "terminal";
  const isCollectionReceipt =
    query.get("collect") === "1" ||
    query.get("collect") === "true" ||
    query.get("collection") === "1";
  const docParam = String(query.get("doc") || "")
    .trim()
    .toLowerCase()
    .replace(/-/g, "_");
  // Verification Points → invoice; Invoice Separation → gin/dispatch
  const isDispatchDoc =
    docParam === "gin" ||
    docParam === "dispatch" ||
    docParam === "goods_issue" ||
    docParam === "goods_issue_note" ||
    docParam === "delivery_order" ||
    (!docParam &&
      !isCollectionReceipt &&
      Boolean(packCode || printAll || branchIdFilter));
  const isInvoiceDoc = !isDispatchDoc;
  const documentMode = isDispatchDoc ? "dispatch" : "invoice";
  const activeBusiness = useSelector((state) => state.auth.activeBusiness);
  const user = useSelector((state) => state.auth.user);
  const facilityId = activeBusiness?.id;
  const closedAfterPrintRef = useRef(false);
  const didAutoPrintRef = useRef(false);
  const [invoiceData, setInvoiceData] = useState(null);
  const [invoiceByCode, setInvoiceByCode] = useState({});
  const [batchInvoices, setBatchInvoices] = useState([]);
  const [packs, setPacks] = useState([]);
  const [activePack, setActivePack] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [didAutoPrint, setDidAutoPrint] = useState(false);
  const [dispatchPrintArmed, setDispatchPrintArmed] = useState(true);
  const [batchPrintMode, setBatchPrintMode] = useState("vat");
  const [batchPrintInColor, setBatchPrintInColor] = useState(() =>
    Boolean(activeBusiness?.sales_invoice_print_in_color),
  );
  useEffect(() => {
    setBatchPrintInColor(Boolean(activeBusiness?.sales_invoice_print_in_color));
  }, [activeBusiness?.sales_invoice_print_in_color]);

  const fetchInvoice = useCallback(() => {
    if (!facilityId || !uniqueSaleCodes.length) {
      return;
    }

    if (isInvoiceBatch && printAll) {
      setIsLoading(true);
      setHasError(false);
      setInvoiceData(null);
      setInvoiceByCode({});
      setPacks([]);
      setActivePack(null);
      setBatchInvoices([]);
      let pending = uniqueSaleCodes.length;
      const byCode = {};
      const allPacks = [];
      const finish = () => {
        pending -= 1;
        if (pending > 0) return;
        const first = uniqueSaleCodes.map((code) => byCode[code]).find(Boolean);
        setInvoiceByCode({ ...byCode });
        setInvoiceData(first || null);
        setPacks(allPacks);
        setIsLoading(false);
        if (!first) {
          setHasError(true);
          toast.error("Unable to load the selected invoices");
        }
      };
      uniqueSaleCodes.forEach((code) => {
        _fetchApi(
          `/api/v1/transactions/get-sale?sale_code=${encodeURIComponent(
            code,
          )}&facility_id=${facilityId}${
            customerNo
              ? `&customer_no=${encodeURIComponent(customerNo)}`
              : ""
          }`,
          (response) => {
            if (response.success && response.data) {
              byCode[code] = response.data;
            }
            const params = new URLSearchParams({
              facilityId,
              saleCode: code,
            });
            _fetchApi(
              `/api/v1/sale-workflows/fulfillments?${params.toString()}`,
              (packRes) => {
                if (packRes.success) {
                  allPacks.push(...(packRes.results || []));
                }
                finish();
              },
              finish,
            );
          },
          finish,
        );
      });
      return;
    }

    if (isInvoiceBatch) {
      setIsLoading(true);
      setHasError(false);
      setInvoiceData(null);
      setInvoiceByCode({});
      setPacks([]);
      setActivePack(null);
      let pending = uniqueSaleCodes.length;
      const results = uniqueSaleCodes.map((code) => ({
        code,
        data: null,
        error: false,
      }));
      uniqueSaleCodes.forEach((code, idx) => {
        _fetchApi(
          `/api/v1/transactions/get-sale?sale_code=${encodeURIComponent(
            code,
          )}&facility_id=${facilityId}${
            customerNo
              ? `&customer_no=${encodeURIComponent(customerNo)}`
              : ""
          }`,
          (response) => {
            results[idx] = {
              code,
              data: response.success ? response.data : null,
              error: !response.success,
            };
            pending -= 1;
            if (pending <= 0) {
              setBatchInvoices([...results]);
              setIsLoading(false);
              if (results.every((row) => row.error || !row.data)) {
                setHasError(true);
                toast.error("Unable to load the selected invoices");
              }
            }
          },
          () => {
            results[idx] = { code, data: null, error: true };
            pending -= 1;
            if (pending <= 0) {
              setBatchInvoices([...results]);
              setIsLoading(false);
              if (results.every((row) => row.error || !row.data)) {
                setHasError(true);
                toast.error("Unable to load the selected invoices");
              }
            }
          },
        );
      });
      return;
    }

    if (!previewSaleCode) {
      return;
    }

    setIsLoading(true);
    setHasError(false);
    setActivePack(null);
    setBatchInvoices([]);
    setInvoiceByCode({});
    const loadPacks = printAll || Boolean(packCode);
    let pending = loadPacks ? 2 : 1;
    const finishLoad = () => {
      pending -= 1;
      if (pending <= 0) setIsLoading(false);
    };
    _fetchApi(
      `/api/v1/transactions/get-sale?sale_code=${encodeURIComponent(
        previewSaleCode,
      )}&facility_id=${facilityId}${
        customerNo ? `&customer_no=${encodeURIComponent(customerNo)}` : ""
      }${isDispatchDoc ? "&omit_logo=1" : ""}`,
      (response) => {
        if (response.success) {
          setInvoiceData(response.data);
        } else {
          setHasError(true);
          toast.error(response.message || "Failed to fetch invoice data");
        }
        finishLoad();
      },
      (error) => {
        setHasError(true);
        console.error("Error fetching invoice data:", error);
        toast.error("Failed to fetch invoice data");
        finishLoad();
      },
    );
    if (loadPacks) {
      const params = new URLSearchParams({
        facilityId,
        saleCode: previewSaleCode,
      });
      _fetchApi(
        `/api/v1/sale-workflows/fulfillments?${params.toString()}`,
        (packRes) => {
          if (packRes.success) {
            const list = packRes.results || [];
            setPacks(list);
            if (packCode) {
              const match =
                list.find((p) => p.pack_code === packCode) ||
                list.find(
                  (p) => String(p.branch_id) === String(branchIdFilter),
                ) ||
                null;
              setActivePack(match);
            }
          } else {
            setPacks([]);
          }
          finishLoad();
        },
        () => {
          setPacks([]);
          finishLoad();
        },
      );
    }
  }, [
    facilityId,
    printAll,
    packCode,
    branchIdFilter,
    isInvoiceBatch,
    previewSaleCode,
    uniqueSaleCodes.join(","),
    customerNo,
    isDispatchDoc,
  ]);

  useEffect(() => {
    fetchInvoice();
  }, [fetchInvoice]);

  useEffect(() => {
    if (!uniqueSaleCodes.length && !isLoading) {
      toast.error("Sale code is required to preview the invoice.");
    }
  }, [uniqueSaleCodes.length, isLoading]);

  const resolvedInvoiceData = useMemo(() => {
    const packLines = filterPackLines(
      activePack?.lines,
      lineIdFilter,
      productIdFilter,
    );
    const base = buildBranchInvoiceView(
      invoiceData,
      branchIdFilter,
      packCode,
      branchNameParam || activePack?.branch_name,
      packLines,
    );
    if (!base) return null;
    const printableBase =
      Number.isFinite(vatTestDivisor) && vatTestDivisor > 1
        ? buildDividedTestInvoiceView(base, vatTestDivisor)
        : base;
    if (!isCollectionReceipt) return printableBase;
    return {
      ...printableBase,
      collection_receipt: true,
      collected_at: printableBase.collected_at || new Date().toISOString(),
    };
  }, [
    invoiceData,
    branchIdFilter,
    packCode,
    branchNameParam,
    activePack,
    lineIdFilter,
    productIdFilter,
    isCollectionReceipt,
    vatTestDivisor,
  ]);

  const printAllCopies = useMemo(() => {
    if (!printAll || !packs.length) return [];
    return packs.flatMap((pack) => {
      const saleData =
        invoiceByCode[pack.sale_code] || invoiceData;
      if (!saleData) return [];
      const lines =
        Array.isArray(pack.lines) && pack.lines.length ? pack.lines : [null];
      return lines.map((line) => ({
        pack,
        line,
        key: line?.id
          ? `${pack.sale_code || ""}-${pack.id}-${line.id}`
          : `${pack.sale_code || ""}-${pack.id}`,
        data: buildBranchInvoiceView(
          saleData,
          pack.branch_id,
          pack.pack_code,
          pack.branch_name || null,
          line ? [line] : pack.lines || null,
        ),
      }));
    });
  }, [printAll, invoiceData, invoiceByCode, packs]);

  const batchCopies = useMemo(() => {
    if (!isInvoiceBatch) return [];
    return batchInvoices
      .map((row) => {
        if (!row?.data) {
          return { code: row.code, data: null, error: true };
        }
        const base = buildBranchInvoiceView(row.data);
        const printable =
          Number.isFinite(vatTestDivisor) && vatTestDivisor > 1
            ? buildDividedTestInvoiceView(base, vatTestDivisor)
            : base;
        return { code: row.code, data: printable, error: false };
      })
      .filter((row) => row.data);
  }, [isInvoiceBatch, batchInvoices, vatTestDivisor]);

  // Respect business system setting: PDF/A4, A5, or Terminal/thermal.
  // Prefer live invoice business over stale Redux session when present.
  // Collection receipts always use thermal. Do not let thermal=1 override A5/PDF settings.
  const receiptType = String(
    invoiceData?.business?.default_receipt_type ||
      activeBusiness?.default_receipt_type ||
      "pdf",
  )
    .trim()
    .toLowerCase();
  const isTerminalReceipt =
    isCollectionReceipt ||
    receiptType === "terminal" ||
    (forceThermal && receiptType !== "a5" && receiptType !== "pdf");
  const paperSize = receiptType === "a5" ? "a5" : "a4";
  const paperLabel = paperSize === "a5" ? "A5" : "A4";

  const printDeliveryOrderRaw = [
    invoiceData?.business?.print_delivery_order,
    activeBusiness?.print_delivery_order,
  ].find((v) => v !== undefined && v !== null);
  const deliveryOrderEnabled =
    printDeliveryOrderRaw === undefined || printDeliveryOrderRaw === null
      ? true
      : !!printDeliveryOrderRaw;
  const deliveryOrderFormat = String(
    invoiceData?.business?.delivery_order_format ||
      activeBusiness?.delivery_order_format ||
      "match",
  )
    .trim()
    .toLowerCase();
  const deliveryDocumentType = String(
    invoiceData?.business?.delivery_document_type ||
      activeBusiness?.delivery_document_type ||
      "delivery_order",
  )
    .trim()
    .toLowerCase()
    .replace(/-/g, "_");
  const isGoodsIssueNote = deliveryDocumentType === "goods_issue_note";
  const dispatchDocLabel = isGoodsIssueNote
    ? "Goods Issue Note"
    : "Delivery Order";
  const showThermalDeliveryOrder =
    isDispatchDoc &&
    !isCollectionReceipt &&
    deliveryOrderEnabled &&
    deliveryOrderFormat === "thermal";
  const showMatchDispatchOnly =
    isDispatchDoc &&
    !isCollectionReceipt &&
    deliveryOrderEnabled &&
    deliveryOrderFormat !== "thermal";
  const showSalesInvoice = isInvoiceDoc && !isTerminalReceipt;
  const showMatchDispatchDocument = showMatchDispatchOnly;
  const showTerminalSalesReceipt =
    isTerminalReceipt && !showThermalDeliveryOrder && !showMatchDispatchDocument;

  const importantNoteText = (() => {
    const configured = [
      invoiceData?.business?.terms_conditions,
      activeBusiness?.terms_conditions,
    ].find((v) => v !== undefined && v !== null);
    if (configured === undefined) {
      return "Thank you for patronizing us. We look forward to your return and to continuing to do business with you, and all goods sold in good condition are final. No refunds or exchanges will be accepted after purchase.";
    }
    return String(configured).trim();
  })();

  const poweredByText = (() => {
    const configured = [
      invoiceData?.business?.invoice_powered_by,
      activeBusiness?.invoice_powered_by,
    ].find((v) => v !== undefined && v !== null);
    if (configured === undefined) {
      return "This solution is powered by Nexifour Limited";
    }
    return String(configured).trim();
  })();

  const handlePrintThermalDeliveryOrder = () => {
    toast.message("Printing slip to content height", {
      description: `Set Scale to Actual size / 100%. Paper size should match the short ${dispatchDocLabel} — not 72 × 210 mm.`,
      duration: 6000,
    });
    printThermalDeliveryOrder();
  };

  const [localInvoicePrintCount, setInvoicePrintCount] = useState(0);
  const [localGoodsIssuePrintCount, setGoodsIssuePrintCount] = useState(0);
  const invoicePrintCount = Math.max(
    localInvoicePrintCount,
    Number(resolvedInvoiceData?.invoice_print_count) || 0,
  );
  const goodsIssuePrintCount = Math.max(
    localGoodsIssuePrintCount,
    Number(resolvedInvoiceData?.goods_issue_print_count) || 0,
  );
  const invoiceAlreadyPrinted = invoicePrintCount > 0;
  const goodsIssueAlreadyPrinted = goodsIssuePrintCount > 0;
  const autoWillPrintInvoice =
    autoPrint &&
    isInvoiceDoc &&
    (!invoiceAlreadyPrinted || reprintFromList);
  const salesInvoiceUsesButtonPrint =
    isInvoiceDoc && !isTerminalReceipt && !printAll && !isInvoiceBatch;
  const dispatchUsesComponentPrint =
    showMatchDispatchDocument && !printAll && !isInvoiceBatch;
  const blockInvoicePrint =
    isInvoiceDoc &&
    ((invoiceAlreadyPrinted && !reprintFromList) ||
      (!salesInvoiceUsesButtonPrint &&
        (autoWillPrintInvoice || didAutoPrint)));
  const invoicePrintLockMessage =
    isInvoiceDoc && invoiceAlreadyPrinted && !reprintFromList
      ? "Already printed. Reprint this invoice from Invoice List."
      : "";

  const applyPrintCounts = (response) => {
    if (!response) return;
    if (response.invoice_print_count != null) {
      setInvoicePrintCount(Number(response.invoice_print_count) || 0);
    }
    if (response.goods_issue_print_count != null) {
      setGoodsIssuePrintCount(Number(response.goods_issue_print_count) || 0);
    }
  };

  const recordPrint = useCallback(
    (document, done) => {
      if (!facilityId || !previewSaleCode) {
        done?.({ success: false, message: "Invoice is required" });
        return Promise.resolve({ success: false });
      }
      return new Promise((resolve) => {
        _postApi(
          "/api/v1/sale-workflows/record-print",
          {
            facilityId,
            saleCode: previewSaleCode,
            document,
            updated_by: user?.id,
          },
          (response) => {
            applyPrintCounts(response);
            done?.(response);
            resolve(response || { success: true });
          },
          (err) => {
            const failed = {
              success: false,
              message: err?.message || "Could not mark this document printed",
            };
            done?.(failed);
            resolve(failed);
          },
        );
      });
    },
    [facilityId, previewSaleCode, user?.id],
  );

  const markDispatchBeforePrint = useCallback(async () => {
    if (!isDispatchDoc) return true;
    const response = await recordPrint("goods_issue");
    if (!response?.success) {
      toast.error(
        response?.message ||
          "Could not mark this invoice separated. Check the network and try again.",
      );
      return false;
    }
    return true;
  }, [isDispatchDoc, recordPrint]);

  useEffect(() => {
    if (!autoPrint || !isDispatchDoc) {
      setDispatchPrintArmed(true);
      return undefined;
    }
    let cancelled = false;
    setDispatchPrintArmed(false);
    (async () => {
      const marked = await markDispatchBeforePrint();
      if (!cancelled) setDispatchPrintArmed(Boolean(marked));
    })();
    return () => {
      cancelled = true;
    };
  }, [autoPrint, isDispatchDoc, markDispatchBeforePrint, previewSaleCode]);

  const closeAfterFirstInvoicePrint = useCallback(() => {
    if (!isInvoiceDoc || closedAfterPrintRef.current) return;
    if (invoiceAlreadyPrinted && !reprintFromList) return;
    closedAfterPrintRef.current = true;
    recordPrint("invoice", () => navigate(-1));
  }, [
    invoiceAlreadyPrinted,
    isInvoiceDoc,
    navigate,
    recordPrint,
    reprintFromList,
  ]);

  const leaveAutoDispatchPage = useCallback(() => {
    if (!autoPrint || !isDispatchDoc || closedAfterPrintRef.current) return;
    closedAfterPrintRef.current = true;
    navigate(-1);
  }, [autoPrint, isDispatchDoc, navigate]);

  const openGoodsIssueReprint = useCallback(() => {
    if (!previewSaleCode) return;
    const params = new URLSearchParams({
      sale_code: previewSaleCode,
      doc: "gin",
      print_all: "1",
      per_product: "1",
    });
    navigate(`/app/sales/invoice-preview?${params.toString()}`);
  }, [navigate, previewSaleCode]);

  useEffect(() => {
    if (!autoPrint || isLoading) return undefined;
    if (isInvoiceDoc && invoiceAlreadyPrinted && !reprintFromList) return undefined;
    if (isDispatchDoc && !dispatchPrintArmed) return undefined;
    if (printAll && printAllCopies.length === 0) return undefined;
    if (isInvoiceBatch && batchCopies.length === 0) return undefined;
    if (!printAll && !isInvoiceBatch && !resolvedInvoiceData) return undefined;
    if (didAutoPrintRef.current) return undefined;

    // Mark done only when print actually starts. A cleanup that runs first
    // (React Strict Mode, or data arriving) must be able to try again.
    // The sales invoice uses the same idea inside the invoice component.
    let attempts = 0;
    const timer = setInterval(() => {
      if (didAutoPrintRef.current) {
        clearInterval(timer);
        return;
      }
      attempts += 1;
      if (showThermalDeliveryOrder) {
        const slip = document.querySelector(
          ".thermal-do-root, .thermal-delivery-order-root",
        );
        if (!slip && attempts < 20) return;
      }
      didAutoPrintRef.current = true;
      clearInterval(timer);
      setDidAutoPrint(true);
      if (showThermalDeliveryOrder) {
        printThermalDeliveryOrder(leaveAutoDispatchPage);
      } else if (isTerminalReceipt && printAll) {
        printAllThermalReceipts();
      } else if (isTerminalReceipt) {
        printThermalReceipt("both");
      } else if (!salesInvoiceUsesButtonPrint && !dispatchUsesComponentPrint) {
        window.print();
      }
    }, 50);
    return () => clearInterval(timer);
  }, [
    autoPrint,
    isLoading,
    isInvoiceDoc,
    invoiceAlreadyPrinted,
    reprintFromList,
    isTerminalReceipt,
    printAll,
    printAllCopies.length,
    isInvoiceBatch,
    batchCopies.length,
    resolvedInvoiceData,
    salesInvoiceUsesButtonPrint,
    dispatchUsesComponentPrint,
    showThermalDeliveryOrder,
    leaveAutoDispatchPage,
    dispatchPrintArmed,
    isDispatchDoc,
  ]);

  useEffect(() => {
    if (!autoPrint || !isDispatchDoc) return undefined;
    const onAfterPrint = () => leaveAutoDispatchPage();
    window.addEventListener("afterprint", onAfterPrint);
    return () => window.removeEventListener("afterprint", onAfterPrint);
  }, [autoPrint, isDispatchDoc, leaveAutoDispatchPage]);

  useEffect(() => {
    if (!autoPrint || !isInvoiceDoc) return undefined;
    if (invoiceAlreadyPrinted && !reprintFromList) return undefined;
    const onAfterPrint = () => closeAfterFirstInvoicePrint();
    window.addEventListener("afterprint", onAfterPrint);
    return () => window.removeEventListener("afterprint", onAfterPrint);
  }, [
    autoPrint,
    closeAfterFirstInvoicePrint,
    invoiceAlreadyPrinted,
    isInvoiceDoc,
    reprintFromList,
  ]);

  const handleCancel = () => {
    if (
      printAll ||
      packCode ||
      branchIdFilter ||
      isInvoiceBatch ||
      vatTestDivisor > 1
    ) {
      navigate(-1);
      return;
    }
    navigate(-1);
  };

  const handlePrintAll = async () => {
    if (isInvoiceDoc && invoiceAlreadyPrinted && !reprintFromList) {
      toast.message("Already printed", {
        description: "Reprint this invoice from Invoice List.",
      });
      return;
    }
    if (isDispatchDoc) {
      const marked = await markDispatchBeforePrint();
      if (!marked) return;
    } else {
      recordPrint("invoice");
    }
    if (showThermalDeliveryOrder) {
      toast.message("Printing slip to content height", {
        description: `Set Scale to Actual size / 100%. Paper size should match the short ${dispatchDocLabel} — not 72 × 210 mm.`,
        duration: 6000,
      });
      printThermalDeliveryOrder();
      return;
    }
    if (isTerminalReceipt) {
      toast.message("One complete receipt per sheet", {
        description:
          "Each warehouse copy is its own page (no mid-cut). Set Scale to Actual size / 100%. Paper may still show 72×210 — that only adds blank under each copy.",
        duration: 7000,
      });
      printAllThermalReceipts();
      return;
    }
    window.print();
  };

  const downloadPreviewPdf = async () => {
    const el =
      document.querySelector(".invoice-container") ||
      document.querySelector(".invoice-print-section");
    try {
      await downloadElementPdf(el, `${previewSaleCode || "invoice"}.pdf`);
    } catch (error) {
      console.error("PDF download failed:", error);
      toast.error("Could not download PDF");
    }
  };

  const downloadPreviewExcel = async () => {
    try {
      await downloadRowsExcel(
        invoiceExcelPayload(resolvedInvoiceData, previewSaleCode),
      );
    } catch (error) {
      console.error("Excel download failed:", error);
      toast.error("Could not download Excel");
    }
  };

  useEffect(() => {
    if (!downloadParam || isLoading || didDownloadRef.current) return;
    if (!resolvedInvoiceData) return;
    didDownloadRef.current = true;
    if (downloadParam === "excel") {
      downloadPreviewExcel();
      return;
    }
    if (downloadParam === "pdf") {
      const timer = setTimeout(() => {
        downloadPreviewPdf();
      }, 500);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [downloadParam, isLoading, resolvedInvoiceData]);

  const handlePrintThermal = async () => {
    if (isInvoiceDoc && invoiceAlreadyPrinted && !reprintFromList) {
      toast.message("Already printed", {
        description: "Reprint this invoice from Invoice List.",
      });
      return;
    }
    if (isDispatchDoc) {
      const marked = await markDispatchBeforePrint();
      if (!marked) return;
    }
    toast.message("Check Paper size in the print dialog", {
      description:
        "If it says 72 × 210 mm you will get blank space. Choose the shorter size matching the receipt (or create Custom 72 × 120 mm). Use Actual size / 100%.",
      duration: 8000,
    });
    printThermalReceipt("both");
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-sm text-gray-500">Loading invoice preview…</p>
      </div>
    );
  }

  if (hasError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="bg-white border border-red-200 rounded-md px-4 py-3 shadow-sm text-center">
          <p className="text-sm text-red-600 font-semibold">
            Unable to load invoice details.
          </p>
          <p className="text-xs text-gray-500 mt-1">
            Please verify the sale code or try again later.
          </p>
        </div>
      </div>
    );
  }

  if (isInvoiceBatch && !printAll) {
    const failedCount = batchInvoices.filter(
      (row) => row.error || !row.data,
    ).length;
    return (
      <div className="min-h-screen bg-gray-50 py-6 print-all-root">
        <style>{`
          @media print {
            .no-print { display: none !important; }
            html, body {
              background: white !important;
              margin: 0 !important;
              padding: 0 !important;
              height: auto !important;
              overflow: visible !important;
            }
            body * {
              visibility: hidden;
            }
            .print-invoice-stack,
            .print-invoice-stack * {
              visibility: visible;
            }
            .print-invoice-stack {
              position: absolute !important;
              inset: 0 auto auto 0 !important;
              width: 100% !important;
              margin: 0 !important;
              padding: 0 !important;
              background: white !important;
            }
            .print-all-root {
              background: white !important;
              min-height: 0 !important;
              padding: 0 !important;
              margin: 0 !important;
            }
            @page { size: ${paperLabel} portrait; margin: 8mm; }
            .batch-invoice-copy {
              break-after: page;
              page-break-after: always;
              margin: 0 !important;
            }
            .batch-invoice-copy:last-child {
              break-after: auto;
              page-break-after: auto;
            }
            .print-invoice-stack .invoice-container {
              width: 100% !important;
              max-width: 100% !important;
              margin: 0 auto !important;
              box-shadow: none !important;
              overflow: visible !important;
              height: auto !important;
              max-height: none !important;
            }
            .print-invoice-stack .invoice-page-half {
              page-break-after: auto !important;
              break-after: auto !important;
            }
            .print-invoice-stack .invoice-items-table {
              width: 100% !important;
              table-layout: fixed !important;
            }
            .print-invoice-stack .invoice-items-table th,
            .print-invoice-stack .invoice-items-table td {
              color: #000 !important;
              background: #fff !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
          }
        `}</style>
        <div className="no-print max-w-4xl mx-auto px-4 mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex-1">
            <strong>
              {Number.isFinite(vatTestDivisor) && vatTestDivisor > 1
                ? "VAT output test copy"
                : "Invoice preview"}
            </strong>
            <span className="block text-xs text-emerald-800 mt-0.5">
              {batchCopies.length} invoice
              {batchCopies.length === 1 ? "" : "s"}
              {Number.isFinite(vatTestDivisor) && vatTestDivisor > 1
                ? ` · amounts divided by ${vatTestDivisor}`
                : ""}
              {failedCount
                ? ` · ${failedCount} could not be loaded`
                : ""}
              {" — "}one {paperLabel} page per invoice.
              {Number.isFinite(vatTestDivisor) && vatTestDivisor > 1
                ? " This does not post to the ledger."
                : ""}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-md border border-slate-300 overflow-hidden bg-white"
              role="tablist"
              aria-label="Customer copy type"
            >
              <button
                type="button"
                role="tab"
                aria-selected={batchPrintMode === "amount"}
                onClick={() => setBatchPrintMode("amount")}
                className={`px-3 py-1 text-sm transition-colors ${
                  batchPrintMode === "amount"
                    ? "bg-[var(--aa-navy)] text-white"
                    : "bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                Amount only
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={batchPrintMode === "vat"}
                onClick={() => setBatchPrintMode("vat")}
                className={`px-3 py-1 text-sm border-l border-slate-300 transition-colors ${
                  batchPrintMode === "vat"
                    ? "bg-[var(--aa-navy)] text-white"
                    : "bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                With VAT
              </button>
            </div>
            <div
              className="inline-flex rounded-md border border-slate-300 overflow-hidden bg-white"
              role="tablist"
              aria-label="Print color"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!batchPrintInColor}
                onClick={() => setBatchPrintInColor(false)}
                className={`px-3 py-1 text-sm transition-colors ${
                  !batchPrintInColor
                    ? "bg-[var(--aa-navy)] text-white"
                    : "bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                Black and white
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={batchPrintInColor}
                onClick={() => setBatchPrintInColor(true)}
                className={`px-3 py-1 text-sm border-l border-slate-300 transition-colors ${
                  batchPrintInColor
                    ? "bg-[var(--aa-navy)] text-white"
                    : "bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                Colour
              </button>
            </div>
            <Button
              color="primary"
              onClick={async () => {
                if (isDispatchDoc) {
                  const marked = await markDispatchBeforePrint();
                  if (!marked) return;
                }
                window.print();
              }}
            >
              <Printer className="inline w-4 h-4 mr-2" />
              Print all
            </Button>
            <Button color="secondary" outline onClick={handleCancel}>
              Close
            </Button>
          </div>
        </div>
        {batchCopies.length === 0 ? (
          <div className="max-w-4xl mx-auto px-4 text-sm text-gray-500">
            None of the selected invoices could be loaded.
          </div>
        ) : (
          <div className="print-invoice-stack">
            {batchCopies.map(({ code, data }) => (
              <div key={code} className="batch-invoice-copy mb-8 print:mb-0">
                <div className="invoice-print-section">
                  <CreditSaleInvoiceImproved
                    invoiceData={data}
                    business={resolvePrintBusiness(
                      data.business,
                      activeBusiness,
                      facilityId,
                    )}
                    customer={data.customer}
                    date={data.date}
                    customPricing={data.customPricing}
                    customPrices={data.customPrices}
                    customerCopyEnabled={false}
                    customerCopyPrices={{}}
                    setCustomerCopyPrices={() => {}}
                    taxes={data.taxes}
                    discount={data.discount}
                    copyLabel=""
                    showCustomerCopyActions={false}
                    showPrintButton={false}
                    enableInlineCustomerCopyPreview={false}
                    documentMode="invoice"
                    paperSize={paperSize}
                    printMode={batchPrintMode}
                    printInColor={batchPrintInColor}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (printAll) {
    if (!invoiceData) return null;
    return (
      <div className="min-h-screen bg-gray-50 py-6 print-all-root">
        <style>{`
          @media print {
            .no-print { display: none !important; }
            body { background: white !important; margin: 0 !important; }
            aside, nav, header, [data-sidebar], .app-sidebar, .sidebar {
              display: none !important;
            }
            .print-all-root {
              background: white !important;
              min-height: 0 !important;
              padding: 0 !important;
              margin: 0 !important;
            }
            ${
              isTerminalReceipt
                ? `
            /* Backup only — thermal print-all uses printAllThermalReceipts() */
            @page { size: 72mm auto; margin: 0; }
            html, body {
              width: 72mm !important;
              max-width: 72mm !important;
              margin: 0 !important;
              padding: 0 !important;
            }
            body * { display: none !important; }
            .print-all-thermal-list,
            .print-all-thermal-list * {
              display: revert !important;
              visibility: visible !important;
            }
            .print-all-thermal-list {
              display: block !important;
              position: absolute !important;
              top: 0 !important;
              left: 0 !important;
              width: 72mm !important;
              max-width: 72mm !important;
              margin: 0 !important;
              padding: 0 !important;
            }
            .no-print,
            .no-print * {
              display: none !important;
            }
            .branch-invoice-copy {
              display: block !important;
              margin: 0 !important;
              padding: 0 !important;
              width: 72mm !important;
              break-inside: avoid;
              page-break-inside: avoid;
            }
            .thermal-cut-mark {
              display: block !important;
              width: 72mm !important;
              margin: 2mm 0 3mm !important;
              text-align: center;
              font-family: "Courier New", Courier, monospace;
              font-size: 10px;
            }
            .thermal-cut-mark::before {
              content: "- - - - - cut here - - - - -";
              display: block;
            }
            .print-receipt-only,
            .print-receipt-frame,
            .thermal-receipt-set {
              display: block !important;
              width: 72mm !important;
              margin: 0 !important;
              padding: 0 !important;
              border: none !important;
              box-shadow: none !important;
              background: white !important;
              overflow: visible !important;
            }
            .thermal-receipt-root,
            .thermal-receipt-root.thermal-receipt-preview {
              display: block !important;
              width: 72mm !important;
              max-width: 72mm !important;
              margin: 0 !important;
              padding: 1mm 1mm 0 !important;
              box-shadow: none !important;
              border: none !important;
              background: white !important;
              color: #000 !important;
              font-family: "Courier New", Courier, monospace !important;
            }
            `
                : `
            @page { size: ${paperLabel} portrait; margin: 8mm; }
            .branch-invoice-copy {
              break-after: page;
              page-break-after: always;
            }
            .branch-invoice-copy:last-child {
              break-after: auto;
              page-break-after: auto;
            }
            `
            }
          }
          .print-all-thermal-list .print-receipt-frame {
            display: inline-block;
            width: 80mm;
            max-width: 80mm;
            height: auto !important;
            min-height: 0 !important;
          }
          .print-all-thermal-list .print-receipt-only {
            height: auto !important;
            min-height: 0 !important;
            padding: 0 !important;
            background: #fff !important;
          }
        `}</style>
        <div className="no-print max-w-4xl mx-auto px-4 mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="rounded-md border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-900 flex-1">
            <strong>
              {isDispatchDoc
                ? goodsIssuePrintCount > 0
                  ? `Reprint ${dispatchDocLabel} · GIN-${saleCode || previewSaleCode}`
                  : `Print all ${dispatchDocLabel}s`
                : invoicePrintCount > 0
                  ? `Reprint invoice · ${saleCode || previewSaleCode}`
                  : "Print all branch copies"}
            </strong>
            {((isDispatchDoc && goodsIssuePrintCount > 0) ||
              (!isDispatchDoc && invoicePrintCount > 0)) && (
              <span className="block text-xs font-semibold text-violet-800 mt-0.5">
                Printed{" "}
                {isDispatchDoc ? goodsIssuePrintCount : invoicePrintCount}{" "}
                {(isDispatchDoc ? goodsIssuePrintCount : invoicePrintCount) === 1
                  ? "time"
                  : "times"}
              </span>
            )}
            <span className="block text-xs text-violet-700 mt-0.5">
              {printAllCopies.length}{" "}
              {isDispatchDoc
                ? `${dispatchDocLabel.toLowerCase()}${printAllCopies.length === 1 ? "" : "s"}`
                : `branch cop${printAllCopies.length === 1 ? "y" : "ies"}`}{" "}
              for{" "}
              {uniqueSaleCodes.length > 1
                ? `${uniqueSaleCodes.length} invoices`
                : saleCode}{" "}
              —{" "}
              {showThermalDeliveryOrder
                ? "continuous 80mm roll with cut marks between products"
                : isTerminalReceipt
                  ? "continuous 80mm roll with cut marks between products"
                  : `one ${paperLabel} page per product`}
            </span>
          </div>
          <div className="flex gap-2 items-center">
            {isInvoiceDoc && invoicePrintLockMessage ? (
              <span className="text-xs text-slate-600 max-w-xs">
                {invoicePrintLockMessage}
              </span>
            ) : null}
            <Button
              color="primary"
              disabled={isInvoiceDoc && blockInvoicePrint}
              onClick={handlePrintAll}
            >
              <Printer className="inline w-4 h-4 mr-2" />
              {(isDispatchDoc ? goodsIssuePrintCount : invoicePrintCount) > 0
                ? "Reprint"
                : "Print all"}
            </Button>
            <Button color="secondary" outline onClick={handleCancel}>
              Close
            </Button>
          </div>
        </div>

        {printAllCopies.length === 0 ? (
          <div className="max-w-4xl mx-auto px-4 text-sm text-gray-500">
            No branch copies found for this invoice.
          </div>
        ) : showThermalDeliveryOrder ? (
          <div className="print-all-thermal-list max-w-4xl mx-auto px-4 space-y-4">
            {printAllCopies.map(({ pack, line, key, data }, idx) => {
              const branchLabel =
                pack.branch_name || `Warehouse ${pack.branch_id}`;
              const productLabel = line?.item_name || line?.product_id || "";
              const isLast = idx === printAllCopies.length - 1;
              return (
                <div key={key || pack.id} className="branch-invoice-copy mb-4">
                  <div className="no-print mb-2 text-center">
                    <div className="text-sm font-medium text-violet-900">
                      Copy {idx + 1} of {printAllCopies.length}
                      {pack.sale_code ? (
                        <>
                          {" "}
                          · <span className="font-mono">{pack.sale_code}</span>
                        </>
                      ) : null}{" "}
                      · {branchLabel}
                      {productLabel ? ` · ${productLabel}` : ""}{" "}
                      · <span className="font-mono">{pack.pack_code}</span>
                    </div>
                  </div>
                  {data ? (
                    <div className="flex justify-center">
                      <div className="rounded-lg border border-gray-200 bg-white shadow-lg overflow-hidden print-receipt-frame w-[80mm]">
                        <div className="no-print border-b border-gray-100 bg-gray-50 px-3 py-1 text-center">
                          <span className="text-xs font-medium uppercase tracking-wide text-gray-500">
                            80mm · {dispatchDocLabel} · {productLabel || branchLabel}
                          </span>
                        </div>
                        <div className="print-receipt-only bg-white">
                          <ThermalDeliveryOrder
                            preview
                            printCount={goodsIssuePrintCount}
                            documentType={deliveryDocumentType}
                            importantNote={importantNoteText}
                            poweredBy={poweredByText}
                            preparedBy={
                              data?.user?.name ||
                              [data?.user?.firstname, data?.user?.lastname]
                                .filter(Boolean)
                                .join(" ") ||
                              activeBusiness?.business_admin_name ||
                              ""
                            }
                            invoiceData={data}
                            business={resolvePrintBusiness(
                              data.business,
                              activeBusiness,
                              data.facility_id,
                            )}
                            customer={data.customer}
                          />
                        </div>
                      </div>
                    </div>
                  ) : null}
                  {!isLast ? (
                    <div className="thermal-cut-mark" aria-hidden="true" />
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : isTerminalReceipt ? (
          <div className="print-all-thermal-list max-w-4xl mx-auto px-4 space-y-4">
            {printAllCopies.map(({ pack, line, key, data }, idx) => {
              const branchLabel =
                pack.branch_name || `Warehouse ${pack.branch_id}`;
              const productLabel = line?.item_name || line?.product_id || "";
              const isLast = idx === printAllCopies.length - 1;
              return (
                <div key={key || pack.id} className="branch-invoice-copy mb-4">
                  <div className="no-print mb-2 text-center">
                    <div className="text-sm font-medium text-violet-900">
                      Copy {idx + 1} of {printAllCopies.length}
                      {pack.sale_code ? (
                        <>
                          {" "}
                          · <span className="font-mono">{pack.sale_code}</span>
                        </>
                      ) : null}{" "}
                      · {branchLabel}
                      {productLabel ? ` · ${productLabel}` : ""}{" "}
                      · <span className="font-mono">{pack.pack_code}</span>
                    </div>
                  </div>
                  {data ? (
                    <div className="flex justify-center">
                      <div className="rounded-lg border border-gray-200 bg-white shadow-lg overflow-hidden print-receipt-frame w-[80mm]">
                        <div className="no-print border-b border-gray-100 bg-gray-50 px-3 py-1 text-center">
                          <span className="text-xs font-medium uppercase tracking-wide text-gray-500">
                            80mm · {branchLabel} · Customer copy
                          </span>
                        </div>
                        <div className="print-receipt-only bg-white">
                          <ThermalReceipt
                            preview
                            invoiceData={data}
                            business={resolvePrintBusiness(
                              data.business,
                              activeBusiness,
                              data.facility_id,
                            )}
                            customer={data.customer}
                          />
                        </div>
                      </div>
                    </div>
                  ) : null}
                  {!isLast ? (
                    <div className="thermal-cut-mark" aria-hidden="true" />
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          printAllCopies.map(({ pack, line, key, data }, idx) => {
            const branchLabel =
              pack.branch_name || `Warehouse ${pack.branch_id}`;
            const productLabel = line?.item_name || line?.product_id || "";
            return (
              <div key={key || pack.id} className="branch-invoice-copy mb-8">
                <div className="no-print max-w-4xl mx-auto px-4 mb-2 text-center">
                  <div className="text-sm font-medium text-violet-900">
                    Copy {idx + 1} of {printAllCopies.length}
                    {pack.sale_code ? (
                      <>
                        {" "}
                        · <span className="font-mono">{pack.sale_code}</span>
                      </>
                    ) : null}{" "}
                    · {branchLabel}
                    {productLabel ? ` · ${productLabel}` : ""} ·{" "}
                    <span className="font-mono">{pack.pack_code}</span>
                  </div>
                </div>
                {data ? (
                  <div className="invoice-print-section">
                    <CreditSaleInvoiceImproved
                      invoiceData={data}
                      business={resolvePrintBusiness(
                        data.business,
                        activeBusiness,
                        facilityId,
                      )}
                      customer={data.customer}
                      date={data.date}
                      customPricing={data.customPricing}
                      customPrices={data.customPrices}
                      customerCopyEnabled={false}
                      customerCopyPrices={{}}
                      setCustomerCopyPrices={() => {}}
                      taxes={data.taxes}
                      discount={data.discount}
                      copyLabel={branchLabel}
                      showCustomerCopyActions={false}
                      enableInlineCustomerCopyPreview={false}
                      warehouseDualSignature
                      documentMode={documentMode}
                      paperSize={paperSize}
                      onBeforePrint={
                        isDispatchDoc ? markDispatchBeforePrint : undefined
                      }
                      onCancel={handleCancel}
                    />
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    );
  }

  if (!resolvedInvoiceData) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50 py-6">
      {packCode || resolvedInvoiceData.branch_pack_id != null ? (
        <div className="max-w-4xl mx-auto px-4 mb-4 no-print">
          <div
            className={`rounded-md border px-4 py-3 text-sm ${
              isCollectionReceipt
                ? "border-orange-200 bg-orange-50 text-orange-900"
                : "border-violet-200 bg-violet-50 text-violet-900"
            }`}
          >
            <strong>
              {isCollectionReceipt
                ? "Warehouse collection receipt"
                : isDispatchDoc
                  ? `${dispatchDocLabel} · warehouse copy`
                  : "Warehouse invoice copy"}
            </strong>
            {resolvedInvoiceData.branch_name
              ? ` · ${resolvedInvoiceData.branch_name}`
              : ""}
            {lineIdFilter || productIdFilter
              ? ` · ${
                  resolvedInvoiceData.items?.[0]?.description ||
                  resolvedInvoiceData.items?.[0]?.item_name ||
                  "Product"
                }`
              : ""}
            {packCode ? ` · ${packCode}` : ""}
            <span
              className={`block text-xs mt-0.5 ${
                isCollectionReceipt ? "text-orange-700" : "text-violet-700"
              }`}
            >
              {isCollectionReceipt
                ? isTerminalReceipt
                  ? "Thermal (80mm) collection slip — warehouse release + customer receive signatures."
                  : `${paperLabel} collection slip — warehouse release + customer receive signatures.`
                : isDispatchDoc
                  ? showThermalDeliveryOrder
                    ? `Thermal (80mm) ${dispatchDocLabel} for this product — print at Invoice Separation.`
                    : `${paperLabel} ${dispatchDocLabel} for this product — print at Invoice Separation.`
                  : isTerminalReceipt
                    ? "Thermal (80mm) from system settings — one customer copy for this branch."
                    : `${paperLabel} / PDF from system settings — full invoice for this warehouse branch.`}
            </span>
          </div>
        </div>
      ) : null}
      {showTerminalSalesReceipt && (
        <div className="invoice-print-section max-w-4xl mx-auto px-4">
          <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                {isCollectionReceipt
                  ? "Collection receipt preview"
                  : "Thermal receipt preview"}
              </h2>
              <p className="text-sm text-gray-500">
                {isCollectionReceipt
                  ? "Terminal / thermal (80mm) — warehouse collection copy"
                  : "Terminal / thermal (80mm) — review before printing"}
              </p>
              <p className="text-xs text-amber-700 mt-1 max-w-md">
                To avoid blank paper: in the print dialog set Paper size away from
                fixed <strong>72 × 210 mm</strong> (use the short custom size or
                create 72 × 120 mm). Scale = Actual size.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {isInvoiceDoc && invoiceAlreadyPrinted ? (
                <Button color="secondary" outline onClick={openGoodsIssueReprint}>
                  <Printer className="inline w-4 h-4 mr-2" />
                  Reprint {dispatchDocLabel}
                </Button>
              ) : null}
              {isInvoiceDoc && invoicePrintLockMessage ? (
                <span className="text-xs text-slate-600 max-w-xs">
                  {invoicePrintLockMessage}
                </span>
              ) : null}
              <Button color="secondary" outline onClick={downloadPreviewPdf}>
                <Download className="inline w-4 h-4 mr-2" />
                PDF
              </Button>
              <Button color="secondary" outline onClick={downloadPreviewExcel}>
                <FileSpreadsheet className="inline w-4 h-4 mr-2" />
                Excel
              </Button>
              <Button
                color="primary"
                disabled={isInvoiceDoc && blockInvoicePrint}
                onClick={handlePrintThermal}
              >
                <Printer className="inline w-4 h-4 mr-2" />
                {isCollectionReceipt
                  ? "Print collection receipt"
                  : invoiceAlreadyPrinted
                    ? "Reprint receipt"
                    : "Print receipt"}
              </Button>
              <Button color="secondary" outline onClick={handleCancel}>
                Close
              </Button>
            </div>
          </div>

          <div
            className={`mb-3 rounded-md border px-4 py-3 text-sm ${
              isCollectionReceipt
                ? "border-orange-200 bg-orange-50 text-orange-900"
                : "border-emerald-200 bg-emerald-50 text-emerald-900"
            }`}
          >
            <strong>
              {isCollectionReceipt ? "Collection copy" : "Customer copy"}
            </strong>
            <span
              className={`block text-xs mt-0.5 ${
                isCollectionReceipt ? "text-orange-800" : "text-emerald-800"
              }`}
            >
              {isCollectionReceipt
                ? "Goods collection receipt with dual signatures and pack barcode."
                : "One thermal receipt (VAT included in Amt)."}
            </span>
          </div>

          <div className="flex justify-center pb-8">
            <div className="rounded-lg border border-gray-200 bg-white shadow-lg overflow-hidden">
              <div className="border-b border-gray-100 bg-gray-50 px-3 py-1 text-center">
                <span className="text-xs font-medium uppercase tracking-wide text-gray-500">
                  {isCollectionReceipt
                    ? "80mm · Collection receipt"
                    : "80mm · Customer copy"}
                </span>
              </div>
              <div className="p-0.5 bg-gray-100">
                <ThermalReceipt
                  preview
                  invoiceData={resolvedInvoiceData}
                  business={resolvePrintBusiness(
                    resolvedInvoiceData.business,
                    activeBusiness,
                    resolvedInvoiceData.facility_id,
                  )}
                  customer={resolvedInvoiceData.customer}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {(showSalesInvoice || showMatchDispatchDocument) && (
        <div className="invoice-print-section">
          <CreditSaleInvoiceImproved
            invoiceData={resolvedInvoiceData}
            business={resolvePrintBusiness(
              resolvedInvoiceData.business,
              activeBusiness,
              facilityId,
            )}
            customer={resolvedInvoiceData.customer}
            date={resolvedInvoiceData.date}
            customPricing={resolvedInvoiceData.customPricing}
            customPrices={resolvedInvoiceData.customPrices}
            customerCopyEnabled={false}
            customerCopyPrices={resolvedInvoiceData.customerCopyPrices}
            customerCopyTaxesData={resolvedInvoiceData.customerCopyTaxes}
            customerCopyDiscountData={resolvedInvoiceData.customerCopyDiscount}
            setCustomerCopyPrices={() => {}}
            taxes={resolvedInvoiceData.taxes}
            discount={resolvedInvoiceData.discount}
            copyLabel={
              resolvedInvoiceData.branch_name ||
              (packCode ? `Pack ${packCode}` : "")
            }
            showCustomerCopyActions={
              showSalesInvoice &&
              !packCode &&
              !branchIdFilter &&
              !resolvedInvoiceData.is_vat_test_copy
            }
            enableInlineCustomerCopyPreview={false}
            warehouseDualSignature={Boolean(packCode || branchIdFilter)}
            documentMode={documentMode}
            paperSize={paperSize}
            reprintMode={
              isInvoiceDoc ? invoiceAlreadyPrinted : goodsIssueAlreadyPrinted
            }
            printOnce={isInvoiceDoc}
            autoPrintOnce={
              (autoWillPrintInvoice && salesInvoiceUsesButtonPrint) ||
              (autoPrint && dispatchUsesComponentPrint && dispatchPrintArmed)
            }
            onBeforePrint={isDispatchDoc ? markDispatchBeforePrint : undefined}
            disablePrint={isInvoiceDoc && blockInvoicePrint}
            disablePrintReason={invoicePrintLockMessage}
            printCount={isInvoiceDoc ? invoicePrintCount : goodsIssuePrintCount}
            documentNumber={
              isInvoiceDoc
                ? previewSaleCode
                : `GIN-${previewSaleCode || ""}`
            }
            onReprintGoodsIssue={
              isInvoiceDoc && invoiceAlreadyPrinted
                ? openGoodsIssueReprint
                : undefined
            }
            onAfterPrint={
              isInvoiceDoc
                ? closeAfterFirstInvoicePrint
                : () => {
                    leaveAutoDispatchPage();
                  }
            }
            onCancel={handleCancel}
            onCustomerCopySaved={fetchInvoice}
          />
        </div>
      )}

      {showThermalDeliveryOrder && resolvedInvoiceData ? (
        <div className="max-w-4xl mx-auto px-4 pt-2 pb-10">
          <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                Thermal {dispatchDocLabel}
              </h2>
              <p className="text-sm text-gray-500">
                80mm {dispatchDocLabel} — print at Invoice Separation (Sales
                Invoice is printed at Verification Points)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button color="secondary" outline onClick={downloadPreviewPdf}>
                <Download className="inline w-4 h-4 mr-2" />
                PDF
              </Button>
              <Button color="secondary" outline onClick={downloadPreviewExcel}>
                <FileSpreadsheet className="inline w-4 h-4 mr-2" />
                Excel
              </Button>
              <Button
                color="primary"
                onClick={async () => {
                  const marked = await markDispatchBeforePrint();
                  if (!marked) return;
                  handlePrintThermalDeliveryOrder();
                }}
              >
                <Printer className="inline w-4 h-4 mr-2" />
                {goodsIssueAlreadyPrinted ? "Reprint" : "Print"} {dispatchDocLabel}
              </Button>
              <Button color="secondary" outline onClick={handleCancel}>
                Close
              </Button>
            </div>
          </div>
          <div className="flex justify-center">
            <div className="rounded-lg border border-gray-200 bg-white shadow-lg overflow-hidden">
              <div className="border-b border-gray-100 bg-gray-50 px-3 py-1 text-center">
                <span className="text-xs font-medium uppercase tracking-wide text-gray-500">
                  80mm · {dispatchDocLabel}
                </span>
              </div>
              <div className="p-0.5 bg-gray-100">
                <ThermalDeliveryOrder
                  preview
                  printCount={goodsIssuePrintCount}
                  documentType={deliveryDocumentType}
                  importantNote={importantNoteText}
                  poweredBy={poweredByText}
                  preparedBy={
                    resolvedInvoiceData?.user?.name ||
                    [
                      resolvedInvoiceData?.user?.firstname,
                      resolvedInvoiceData?.user?.lastname,
                    ]
                      .filter(Boolean)
                      .join(" ") ||
                    activeBusiness?.business_admin_name ||
                    ""
                  }
                  invoiceData={resolvedInvoiceData}
                  business={resolvePrintBusiness(
                    resolvedInvoiceData.business,
                    activeBusiness,
                    resolvedInvoiceData.facility_id,
                  )}
                  customer={resolvedInvoiceData.customer}
                />
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default InvoicePreview;
