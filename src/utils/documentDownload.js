import ExcelJS from "exceljs";

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function downloadElementPdf(el, filename) {
  if (!el) throw new Error("Nothing to download");
  const html2canvas = (await import("html2canvas")).default;
  const { jsPDF } = await import("jspdf");
  const canvas = await html2canvas(el, {
    scale: 2,
    useCORS: true,
    logging: false,
    backgroundColor: "#ffffff",
    windowWidth: Math.max(el.scrollWidth, el.clientWidth),
  });
  const imgData = canvas.toDataURL("image/png");
  const pdf = new jsPDF("p", "mm", "a4");
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const imgHeight = (canvas.height * pageWidth) / canvas.width;
  let y = 0;
  while (y < imgHeight - 0.5) {
    if (y > 0) pdf.addPage();
    pdf.addImage(imgData, "PNG", 0, -y, pageWidth, imgHeight);
    y += pageHeight;
  }
  pdf.save(filename);
}

export async function downloadRowsExcel({
  filename,
  sheetName = "Sheet1",
  columns,
  rows,
}) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  sheet.columns = columns.map((col) => ({
    header: col.header,
    key: col.key,
    width: col.width || 18,
  }));
  rows.forEach((row) => sheet.addRow(row));
  sheet.getRow(1).font = { bold: true };
  const buffer = await workbook.xlsx.writeBuffer();
  triggerDownload(
    new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`,
  );
}

function invoiceItems(invoiceData) {
  return Array.isArray(invoiceData?.items) ? invoiceData.items : [];
}

export function invoiceExcelPayload(invoiceData, saleCode) {
  const code = saleCode || invoiceData?.sale_code || invoiceData?.invoice_ref || "invoice";
  const customer =
    invoiceData?.customer?.customer_name ||
    invoiceData?.customer_name ||
    invoiceData?.customer?.name ||
    "";
  const rows = invoiceItems(invoiceData).map((item, index) => {
    const qty = Number(item.quantity_sold ?? item.quantity ?? item.qty ?? 0);
    const price = Number(item.selling_price ?? item.price ?? item.unit_price ?? 0);
    return {
      no: index + 1,
      description: item.description || item.item_name || item.name || "",
      sku: item.link_id || item.sku || item.item_code || item.product_id || "",
      qty,
      price,
      amount: Number(item.amount ?? qty * price),
    };
  });
  return {
    filename: `${code}.xlsx`,
    sheetName: "Invoice",
    columns: [
      { header: "Invoice", key: "invoice", width: 16 },
      { header: "Customer", key: "customer", width: 28 },
      { header: "#", key: "no", width: 6 },
      { header: "Description", key: "description", width: 36 },
      { header: "SKU", key: "sku", width: 14 },
      { header: "Qty", key: "qty", width: 10 },
      { header: "Unit price", key: "price", width: 14 },
      { header: "Amount", key: "amount", width: 14 },
    ],
    rows: rows.map((row) => ({
      invoice: code,
      customer,
      ...row,
    })),
  };
}

export function billExcelPayload(billData, invoiceRef) {
  const code =
    invoiceRef || billData?.invoice_ref || billData?.ref_number || "bill";
  const supplier =
    billData?.supplier_name ||
    billData?.supplier?.supplier_name ||
    billData?.vendor_name ||
    "";
  const items = Array.isArray(billData?.items) ? billData.items : [];
  return {
    filename: `${code}.xlsx`,
    sheetName: "Bill",
    columns: [
      { header: "Bill", key: "bill", width: 16 },
      { header: "Supplier", key: "supplier", width: 28 },
      { header: "#", key: "no", width: 6 },
      { header: "Description", key: "description", width: 36 },
      { header: "SKU", key: "sku", width: 14 },
      { header: "Qty", key: "qty", width: 10 },
      { header: "Unit cost", key: "cost", width: 14 },
      { header: "Amount", key: "amount", width: 14 },
    ],
    rows: items.map((item, index) => {
      const qty = Number(item.quantity ?? item.qty ?? 0);
      const cost = Number(item.cost ?? item.unit_cost ?? item.price ?? 0);
      return {
        bill: code,
        supplier,
        no: index + 1,
        description:
          item.item_name || item.description || item.name || item.product_name || "",
        sku: item.sku || item.product_id || item.item_code || "",
        qty,
        cost,
        amount: Number(item.amount ?? item.total ?? qty * cost),
      };
    }),
  };
}

function paymentLegs(data) {
  if (Array.isArray(data?.payment_legs) && data.payment_legs.length) {
    return data.payment_legs;
  }
  if (Array.isArray(data?.items) && data.items.length) {
    return data.items;
  }
  return [
    {
      mode_of_payment:
        data?.mode_of_payment || data?.payment_method || data?.payment_type || "",
      amount: data?.amount_paid ?? data?.cost ?? data?.amount ?? 0,
      account:
        data?.account_info?.name || data?.bank_name || data?.account_name || "",
    },
  ];
}

export function paymentExcelPayload(data, receiptNo) {
  const code =
    receiptNo ||
    data?.invoice_ref ||
    data?.reference_number ||
    data?.receipt_no ||
    "payment";
  const party =
    data?.fullname ||
    data?.customer_name ||
    data?.customer?.customer_name ||
    "";
  return {
    filename: `${code}.xlsx`,
    sheetName: "Payment",
    columns: [
      { header: "Receipt", key: "receipt", width: 18 },
      { header: "Customer", key: "party", width: 28 },
      { header: "Date", key: "date", width: 16 },
      { header: "#", key: "no", width: 6 },
      { header: "Mode", key: "mode", width: 16 },
      { header: "Account", key: "account", width: 24 },
      { header: "Amount", key: "amount", width: 14 },
      { header: "Note", key: "note", width: 32 },
    ],
    rows: paymentLegs(data).map((leg, index) => ({
      receipt: code,
      party,
      date: data?.transaction_date || data?.date || "",
      no: index + 1,
      mode: leg.mode_of_payment || leg.mode || "",
      account:
        leg.account ||
        leg.bank_name ||
        data?.account_info?.name ||
        data?.bank_name ||
        "",
      amount: Number(leg.amount ?? data?.amount_paid ?? data?.cost ?? 0),
      note: data?.description || data?.narration || "",
    })),
  };
}

export function payBillExcelPayload(data, receiptNo) {
  const code =
    receiptNo ||
    data?.reference_number ||
    data?.ref_number ||
    data?.receipt_no ||
    data?.invoice_ref ||
    "pay-bill";
  const party =
    data?.supplier_name ||
    data?.vendor_name ||
    data?.payee ||
    "";
  return {
    filename: `${code}.xlsx`,
    sheetName: "Pay bill",
    columns: [
      { header: "Receipt", key: "receipt", width: 18 },
      { header: "Payee", key: "party", width: 28 },
      { header: "Date", key: "date", width: 16 },
      { header: "#", key: "no", width: 6 },
      { header: "Mode", key: "mode", width: 16 },
      { header: "Account", key: "account", width: 24 },
      { header: "Amount", key: "amount", width: 14 },
      { header: "Note", key: "note", width: 32 },
    ],
    rows: paymentLegs(data).map((leg, index) => ({
      receipt: code,
      party,
      date: data?.transaction_date || data?.date || "",
      no: index + 1,
      mode: leg.mode_of_payment || leg.mode || data?.mode_of_payment || "",
      account:
        leg.account ||
        data?.account_info?.name ||
        data?.bank_name ||
        "",
      amount: Number(leg.amount ?? data?.amount_paid ?? data?.amount ?? 0),
      note: data?.narration || data?.description || "",
    })),
  };
}

export function fetchApiJson(fetchFn, url) {
  return new Promise((resolve, reject) => {
    fetchFn(
      url,
      (res) => resolve(res),
      (err) => reject(err || new Error("Request failed")),
    );
  });
}
