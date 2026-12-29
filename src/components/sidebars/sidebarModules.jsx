import {
  CreditCard,
  FileTextIcon,
  HandHelping,
  LayoutDashboard,
  NotebookPen,
  PackageOpen,
  UserRoundPen,
  Building2,
  Landmark,
  NotebookText,
  Folder,
  Factory,
} from "lucide-react";
import { SETTINGS_TABS } from "@/components/pages/admin/settingsTabs";
import { parseBusinessTypes } from "@/utils/businessTypeUtils";

export const modules = [
  {
    title: "Dashboard",
    url: "/app",
    icon: LayoutDashboard,
    functionality: ["Dashboard"],
    access: [
      "services",
      "retailers",
      "recycling",
      "manufacturing",
      "contractors",
    ],
    subFunctionalities: [
      { title: "Revenue", functionality: ["Dashboard Revenue"] },
      { title: "COGS", functionality: ["Dashboard COGS"] },
      { title: "Gross Profit", functionality: ["Dashboard Gross Profit"] },
      {
        title: "Operating Expenses",
        functionality: ["Dashboard Operating Expenses"],
      },
      { title: "Net Profit", functionality: ["Dashboard Net Profit"] },
      { title: "Profit & Loss", functionality: ["Dashboard Profit & Loss"] },
      {
        title: "Total Receivable",
        functionality: ["Dashboard Total Receivable"],
      },
      { title: "Total Payable", functionality: ["Dashboard Total Payable"] },
      {
        title: "Customer Deposit Balances",
        functionality: ["Dashboard Customer Deposits"],
      },
      {
        title: "Supplier Advance Balances",
        functionality: ["Dashboard Supplier Advances"],
      },
      {
        title: "Outstanding Bills",
        functionality: ["Dashboard Outstanding Bills"],
      },
      {
        title: "Expense Breakdown",
        functionality: ["Dashboard Expense Breakdown"],
      },
      {
        title: "Bank Accounts",
        functionality: ["Dashboard Bank Accounts"],
      },
      {
        title: "Top 5 Selling Products",
        functionality: ["Dashboard Top Products"],
      },
      {
        title: "Top 5 Customers",
        functionality: ["Dashboard Top Customers"],
      },
      {
        title: "Recent Activity",
        functionality: ["Dashboard Recent Activity"],
      },
    ],
  },
  // Customers moved under Sales
  // {
  //   title: "Customers",
  //   url: "#",
  //   icon: UsersRound,
  //   items: [
  //     {
  //       title: "Customers",
  //       url: "/app/customers",
  //       access: [
  //         "services",
  //         "retailers",
  //         "recycling",
  //         "manufacturing",
  //         "contractors",
  //       ],
  //     },
  //   ],
  // },
  // Suppliers moved under Purchase
  // {
  //   title: "Suppliers",
  //   url: "#",
  //   icon: Package,
  //   items: [
  //     {
  //       title: "Suppliers",
  //       url: "/app/suppliers",
  //       access: [
  //         "services",
  //         "retailers",
  //         "recycling",
  //         "manufacturing",
  //         "contractors",
  //       ],
  //     },
  //   ],
  // },
  {
    title: "Inventory",
    url: "#",
    icon: PackageOpen,
    isActive: true,
    items: [
      {
        title: "Goods",
        url: "/app/purchase/inventory?tab=goods-transfer",
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
        functionality: [
          "Goods",
          "Goods List",
          "New Goods Transfer",
          "Transfer History",
          "Pending Approvals",
          "Expired Goods",
          "About to Expire",
          "Reorder Level Alert",
        ],
        subFunctionalities: [
          { title: "Goods" },
          { title: "New Goods Transfer" },
          { title: "Transfer History" },
          { title: "Pending Approvals" },
          { title: "Write-off (Scrap/Loss)" },
          { title: "Expired Goods" },
          { title: "About to Expire" },
          { title: "Reorder Level Alert" },
        ],
      },
      {
        title: "Products & Services",
        url: "/app/inventory/product-list",
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Goods list",
        url: "/app/inventory/inventory-list",
        access: ["retailers", "recycling", "manufacturing", "contractors"],
      },
      // {
      //   title: "Store",
      //   url: "/app/inventory/store",
      //   access: ["services", "retailers", "recycling", "manufacturing"],
      // },
    ],
  },
  {
    title: "Production",
    url: "#",
    icon: Factory,
    functionality: ["Production"],
    items: [
      {
        title: "Record Production",
        url: "/app/production/record-production",
        functionality: ["Record Production", "Production"],
        access: ["manufacturing"],
      },
      {
        title: "WIP Inventory",
        url: "/app/production/wip-inventory",
        functionality: ["WIP Inventory", "Production"],
        access: ["manufacturing"],
      },
      {
        title: "Material Requisition",
        url: "/app/production/requisition",
        functionality: ["Material Requisition", "Production"],
        access: ["manufacturing"],
        requiresBusinessFlag: "enable_material_requisition",
      },
      {
        title: "Material Received Note",
        url: "/app/production/received-note",
        functionality: ["Material Received Note", "Production"],
        access: ["manufacturing"],
      },
      {
        title: "Process Production",
        url: "/app/production/process",
        functionality: ["Process Production", "Production"],
        access: ["manufacturing"],
      },
      {
        title: "Produce",
        url: "/app/production/produce-list",
        functionality: ["Produce", "Production"],
        access: ["recycling"],
      },
      {
        title: "Collection",
        url: "/app/production/collection",
        functionality: ["Collection", "Production"],
        access: ["recycling"],
      },
      {
        title: "Raw Materials",
        url: "/app/production/raw-material-collected",
        functionality: ["Raw Materials", "Production"],
        access: ["recycling"],
      },
      {
        title: "Energy Consumption",
        url: "/app/production/energy-consumption",
        functionality: ["Energy Consumption", "Production"],
        access: ["recycling"],
      },
      {
        title: "Production Automation",
        url: "/app/production/automation",
        functionality: ["Production Automation", "Production"],
        access: ["manufacturing", "recycling"],
      },
      {
        title: "Production Reports",
        url: "/app/production/production-reports",
        functionality: ["Production Reports", "Production"],
        access: ["manufacturing", "recycling"],
      },
    ],
  },
  //Purchase
  {
    title: "Purchase",
    url: "#",
    icon: CreditCard,
    isActive: true,
    items: [
      {
        title: "Vendors",
        url: "/app/suppliers",
        functionality: ["Vendors", "Suppliers", "Supplier Register"],
        subFunctionalities: [
          { title: "All Vendors" },
          { title: "Inventory Vendors" },
          { title: "Expense Vendors" },
        ],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      // {
      //   title: "Purchase list",
      //   url: "/app/purchase/purchase-list",
      //   access: ["services", "retailers", "recycling", "manufacturing"],
      // },
      // {
      //   title: "Suppliers",
      //   url: "/app/purchase/suppliers",
      //   access: ["services", "retailers", "recycling", "manufacturing"],
      // },

      {
        title: "Goods received",
        url: "/app/purchase/purchase-requisition",
        functionality: [
          "Purchase Order",
          "Create Purchase Order",
          "Approve Purchase Order",
          "Purchase Order History",
        ],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
        subFunctionalities: [
          { title: "Create Purchase Order" },
          { title: "Approve Purchase Order" },
          { title: "Purchase Order History" },
        ],
      },
      // {
      //   title: "PO Approval",
      //   url: "/app/purchase/requisition-approval",
      // },
      // {
      //   title: "Purchase Order",
      //   url: "/app/purchase/purchase-order",
      //   access: [
      //     "services",
      //     "retailers",
      //     "recycling",
      //     "manufacturing",
      //     "contractors",
      //   ],
      // },
      {
        title: "Bill",
        url: "/app/expenses/billing",
        functionality: ["Bill", "Billing Expense"],
        subFunctionalities: [
          {
            title: "Create Bill",
            subFunctionalities: [
              {
                title: "Inventory Bill",
                subFunctionalities: [{ title: "Edit PO Bill Lines" }],
              },
              { title: "Expense Bill" },
            ],
          },
          {
            title: "View Expenses Memos",
            subFunctionalities: [
              { title: "All Memos" },
              { title: "Approved Memos" },
              { title: "Pending Memos" },
            ],
          },
          {
            title: "Filter Bills",
            subFunctionalities: [
              { title: "All" },
              { title: "Inventory" },
              { title: "Expenses" },
            ],
          },
        ],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Bill Payments",
        url: "/app/expenses/billing?status=unpaid&dateRange=all",
        functionality: ["Bill", "Billing Expense"],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Input VAT",
        url: "/app/purchase/input-vat",
        functionality: [
          "Input VAT",
          "VAT Report",
          "Bill",
          "Billing Expense",
        ],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Pay Bills",
        url: "/app/payments/pay-bills",
        functionality: ["Pay Bills", "Pay Bill"],
        subFunctionalities: [{ title: "See All Pay Bills" }],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Supplier Advances",
        url: "/app/reports/accounting-reports/advance-report",
        functionality: [
          "Pay Bills",
          "Pay Bill",
          "Accounting Reports",
          "Reports",
        ],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Vendor Credits",
        url: "/app/payments/credit-note/party-vendor",
        functionality: ["Credit & Debit Note", "Credit Note"],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },

      // {
      //   title: "Goods receive note",
      //   url: "/app/purchase/goods-receive-note",
      //   access: ["services", "retailers", "recycling", "manufacturing"],
      // },
      // {
      //   title: "Purchase Order",
      //   url: "/app/purchase/purchase-order",
      //   access: ["services", "retailers", "recycling", "manufacturing"],
      // },
      // {
      //   title: "Generated Memo",
      //   url: "/app/purchase/payment",
      //   access: ["services", "retailers", "recycling", "manufacturing"],
      // },
    ],
  },
  // Expenses moved under Purchase (Bill + Expenses)
  // {
  //   title: "Expenses",
  //   url: "/app/purchase/purchase-invoice",
  //   icon: Banknote,
  //   items: [
  //     {
  //       title: "Billing Expense",
  //       url: "/app/expenses/billing",
  //       access: [
  //         "services",
  //         "retailers",
  //         "recycling",
  //         "manufacturing",
  //         "contractors",
  //       ],
  //     },
  //   ],
  // },
  {
    title: "Projects",
    url: "/app/projects",
    icon: Folder,
    items: [
      {
        title: "Projects",
        url: "/app/projects/project-list",
        functionality: ["Projects"],
        access: ["contractors", "manufacturing"],
      },
    ],
  },

  //Sales — process flow order:
  // Customer → Create Invoice → Collection Point → Invoice Separation
  // → Warehouse Collection → Rebate Ledger → CRM
  {
    title: "Sales",
    url: "#",
    icon: HandHelping,
    items: [
      {
        title: "Customers",
        url: "/app/customers",
        functionality: ["Customers", "Customer Register"],
        subFunctionalities: [
          { title: "Edit Customer" },
          { title: "Opening balance" },
          { title: "Deposit opening balance" },
        ],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Create Invoice",
        url: "/app/sales/sale?view=lines",
        functionality: [
          "Create Invoice",
          "Make sales",
          "Invoices",
          "Make Sales",
        ],
        subFunctionalities: [
          { title: "Cash Payment" },
          { title: "Transfer Payment" },
          { title: "Card Payment" },
          { title: "Credit Payment" },
          { title: "Apply Deposit Payment" },
        ],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Verification Points",
        url: "/app/payments/verification-points",
        functionality: [
          "Verification Points",
          "Collection Points",
          "Cashier",
        ],
        subFunctionalities: [
          { title: "Cash Collection" },
          { title: "Transfer Collection" },
          { title: "POS Collection", aliases: ["Card Collection"] },
          { title: "Credit Collection" },
          { title: "Apply Deposit" },
          {
            title: "Collection Reconciliation",
            subFunctionalities: [
              { title: "Hand-in" },
              { title: "History" },
              { title: "Discount Collection" },
              { title: "Cash" },
              { title: "POS", aliases: ["Card"] },
              { title: "Transfer" },
            ],
          },
          { title: "Imprest" },
          { title: "Pay Bill" },
          { title: "Cash transfer" },
          { title: "Special Invoice Treatment" },
        ],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Edit Invoice",
        url: "/app/sales/edit-invoice",
        functionality: ["Edit Invoice"],
        subFunctionalities: [
          { title: "Edit" },
          { title: "Change" },
        ],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Received Payment",
        url: "/app/payments/receive-payment",
        functionality: [
          "Received Payment",
          "Receive Payment",
          "Payments",
          "Customer Deposit",
        ],
        subFunctionalities: [
          { title: "Deposit Summary" },
          { title: "Deposit History" },
          { title: "Make Deposit" },
        ],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Customer Deposits",
        url: "/app/reports/accounting-reports/deposit-report",
        functionality: [
          "Received Payment",
          "Receive Payment",
          "Customer Deposit",
          "Accounting Reports",
          "Reports",
        ],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Invoice Separation",
        url: "/app/sales/separation",
        functionality: [
          "Invoice Separation",
          "Separation",
          "Make sales",
          "Invoices",
          "Sales",
        ],
        subFunctionalities: [
          { title: "History", functionality: ["Invoice Separation History"] },
          { title: "Reprint Goods Issue Note" },
        ],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Warehouse Collection",
        url: "/app/sales/warehouse-requests",
        functionality: [
          "Warehouse Collection",
          "Warehouse Requests",
        ],
        subFunctionalities: [
          { title: "Warehouse Collection History" },
        ],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Rebate Ledger",
        url: "/app/sales/rebate",
        functionality: ["Rebate Ledger", "Make sales", "Invoices", "Sales"],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "CRM",
        url: "/app/crm",
        functionality: ["CRM"],
        subFunctionalities: [
          { title: "CRM Dashboard" },
          { title: "CRM Customers" },
          { title: "CRM Activities" },
          { title: "CRM Follow-ups" },
          { title: "CRM Feedback" },
          { title: "CRM Segments" },
          { title: "CRM Outreach" },
          { title: "CRM Templates" },
          { title: "CRM Settings" },
        ],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Invoice List",
        url: "/app/sales/invoices",
        functionality: ["Invoice List", "Make sales", "Invoices"],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Invoice Payments",
        url: "/app/sales/invoices?paymentStatus=outstanding&dateRange=all",
        functionality: ["Invoice List", "Make sales", "Invoices"],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Output VAT",
        url: "/app/sales/vat-report",
        functionality: [
          "Output VAT",
          "VAT Report",
          "Sales Report",
          "Invoice List",
          "Make sales",
          "Invoices",
          "Sales",
        ],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      // Sales Process is hidden from the Sales menu (still routed at /app/sales/process)
      // {
      //   title: "Sales Process",
      //   url: "/app/sales/process",
      //   functionality: ["Sales Process", "Make sales", "Invoices", "Sales"],
      //   access: [
      //     "services",
      //     "retailers",
      //     "recycling",
      //     "manufacturing",
      //     "contractors",
      //   ],
      // },
      {
        title: "Price Setup",
        url: "/app/sales/price-setup",
        functionality: ["Make sales", "Invoices", "Products", "Inventory"],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Credit Notes",
        url: "/app/payments/credit-note/party-customer",
        functionality: ["Credit & Debit Note", "Credit Note"],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      // {
      //   title: "Transfer form",
      //   url: "/app/sales/transfer-form",
      //   access: ["services", "retailers", "recycling", "manufacturing","contractors"],
      // },
      // {
      //   title: "Return items",
      //   url: "/app/sales/return-items",
      //   access: ["services", "retailers", "recycling", "manufacturing","contractors"],
      // },
      // {
      //   title: "Receive form",
      //   url: "/app/sales/receive-form",
      //   access: ["services", "retailers", "recycling", "manufacturing","contractors"],
      // },
      // {
      //   title: "Pending sales",
      //   url: "/app/sales/pending-sales",
      //   access: ["services", "retailers", "recycling", "manufacturing","contractors"],
      // },
    ],
  },

  // Asset Register

  {
    title: "Reports",
    url: "#",
    icon: NotebookPen,
    functionality: [
      "Reports",
      "Accounting Reports",
      "Production Reports",
      "Report",
    ],
    items: [
      {
        title: "Accounting Reports",
        url: "/app/reports/accounting-reports",
        functionality: [
          "Accounting Reports",
          "Reports",
          "Report",
        ],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Production Reports",
        url: "/app/production/production-reports",
        functionality: [
          "Production Reports",
          "Reports",
          "Report",
          "Production",
        ],
        access: ["manufacturing", "recycling"],
      },
    ],
  },
  // {
  //   title: "Transactions",
  //   url: "/app/reports/transaction",
  //   icon: HandCoins,
  //   access: ["services", "retailers", "recycling", "manufacturing"],
  // },
  //Audit

  //Account

  {
    title: "Account",
    url: "#",
    icon: Landmark,
    items: [
      {
        title: "Chart of Account",
        url: "/app/account/chart-of-account",
        functionality: ["Chart of Account"],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Journal Entries",
        url: "/app/account/journal-entries",
        functionality: ["Journal Entries"],
        subFunctionalities: [
          { title: "All Journal Entries" },
          { title: "Pending Journal Entries" },
          { title: "Approved Journal Entries" },
          { title: "Reversed Journal Entries" },
        ],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Funds Tranfer",
        url: "/app/account/cash-flow",
        functionality: ["Cash Flow Entries", "Funds Tranfer"],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },

      {
        title: "Bank Reconciliation",
        url: "/app/audit/bank-reconciliation",
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      // {
      //   title: "Create Bank Account",
      //   url: "/app/account/bank-account",
      //   access: ["services", "retailers", "recycling", "manufacturing"],
      // },

      // {
      //   title: "Cash movement",
      //   url: "/app/account/cash-movement",
      //   access: ["services", "retailers", "recycling", "manufacturing"],
      // },
      // {
      //   title: "Generate account Report",
      //   url: "/app/account/generate-account-report",
      //   access: ["services", "retailers", "recycling", "manufacturing"],
      // },
      // {
      //   title: "Opening balance",
      //   url: "/app/account/opening-balance",
      //   access: ["services", "retailers", "recycling", "manufacturing"],
      // },
      // {
      //   title: "Client account statement",
      //   url: "/app/account/client-account-statement",
      //   access: ["services", "retailers", "recycling", "manufacturing"],
      // },
      // {
      //   title: "Budget proposal",
      //   url: "/app/account/budget-proposal",
      //   access: ["services", "retailers", "recycling", "manufacturing"],
      // },
      // {
      //   title: "Account review",
      //   url: "/app/account/account-review",
      //   access: ["services", "retailers", "recycling", "manufacturing"],
      // },

      // {
      //   title: "Manage staff",
      //   url: "/app/account/manage-staff",
      //   access: ["services", "retailers", "recycling", "manufacturing"],
      // },
      {
        title: "Initiate Memo",
        url: "/app/account/initiate-memo",
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      // Approval + history live under Initiate Memo tabs (Create | Approve | History)
      // {
      //   title: "Internal Audit",
      //   url: "/app/account/administrative-review",
      //   access: [
      //     "services",
      //     "retailers",
      //     "recycling",
      //     "manufacturing",
      //     "contractors",
      //   ],
      // },
      // {
      //   title: "Administrative Review",
      //   url: "/app/account/approval",
      //   access: [
      //     "services",
      //     "retailers",
      //     "recycling",
      //     "manufacturing",
      //     "contractors",
      //   ],
      // },
      // {
      //   title: "Payment Voucher",
      //   url: "/app/account/list-of-memos",
      //   access: ["services", "retailers", "recycling", "manufacturing"],
      // },
      // {
      //   title: "Accounts Verification",
      //   url: "/app/account/accounts-verification",
      // },
      // {
      //   title: "Payment Voucher Issuance",
      //   url: "/app/account/payment-voucher",
      // },
      // {
      //   title: "Create Taxes",
      //   url: "/app/account/create-taxes",
      //   access: ["services", "retailers", "recycling", "manufacturing"],
      // },
    ],
  },

  {
    title: "Asset Register",
    url: "/app/assets",
    icon: Building2,
    functionality: [
      "Asset Register",
      "Assets",
      "Fixed Assets",
      "Asset Management",
      // Privilege names used on Manage Staff / membership for this module
      "Asset List",
      "Add Asset",
      "Asset Disposal",
      "Asset Dashboard",
    ],
    access: [
      "services",
      "retailers",
      "recycling",
      "manufacturing",
      "contractors",
    ],
  },
  {
    title: "Payroll",
    url: "#",
    icon: CreditCard,
    items: [
      {
        title: "Employees",
        url: "/app/admin/hr/employees",
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Bonus",
        url: "/app/admin/hr/bonus",
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Loans",
        url: "/app/admin/hr/loans",
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Leave Management",
        url: "/app/admin/hr/leaves",
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Payroll Processing",
        url: "/app/admin/hr/payroll",
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
        subFunctionalities: [
          { title: "Run Payroll" },
          { title: "Payroll History" },
          { title: "Payroll Payment" },
        ],
      },
      {
        title: "Attendance",
        url: "/app/admin/hr/attendance",
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
    ],
  },

  {
    title: "Investments",
    url: "/app/admin/hr/investments",
    icon: Landmark,
    functionality: ["Investments"],
    access: [
      "services",
      "retailers",
      "recycling",
      "manufacturing",
      "contractors",
    ],
  },

  {
    title: "Admin",
    url: "#",
    icon: UserRoundPen,
    items: [
      // {
      //   title: "Manage users",
      //   url: "/app/admin/manage-user",
      //   access: ["services", "retailers", "recycling", "manufacturing"],
      // },
      {
        title: "Manage Users",
        url: "/app/admin/manage-staff",
        // Legacy privilege spellings still present in membership.functionalities
        functionality: [
          "Manage Users",
          "Manage users",
          "Manage staff",
          "Manage Staffs",
        ],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
      {
        title: "Manage Warehouses",
        url: "/app/admin/manage-branches",
        functionality: [
          "Manage Warehouses",
          "Manage Branches",
          "Manage stores",
          "Settings Manage Branches",
        ],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },

      {
        title: "Settings",
        url: "/app/admin/settings",
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
        subFunctionalities: SETTINGS_TABS.map((tab) => ({
          title: tab.privilege,
        })),
      },
      {
        // Lives under the CRM tabs, but linked here too: the CRM sidebar entry
        // is retailer-only, and every business type needs to reach feedback.
        title: "Customer Feedback",
        url: "/app/crm/feedback",
        functionality: ["Customer Feedback", "Admin", "Settings"],
        access: [
          "services",
          "retailers",
          "recycling",
          "manufacturing",
          "contractors",
        ],
      },
    ],
  },
  //to be clearified later
  // {
  //   title: "Settings",
  //   url: "#",
  //   icon: Settings,
  //   items: [
  //     {
  //       title: "Unit of measurement",
  //       url: "/app/settings/unit",
  //       access: ["services", "retailers", "recycling", "manufacturing"],
  //     },
  //     {
  //       title: "Treatment",
  //       url: "/app/settings/treatment",
  //       access: ["services", "retailers", "recycling", "manufacturing"],
  //     },
  //     {
  //       title: "Chart code setup",
  //       url: "/app/settings/chart-code-setup",
  //       access: ["services", "retailers", "recycling", "manufacturing"],
  //     },
  //   ],
  // },
];

export const appTypeAccess = {
  contractors: [
    "Dashboard",
    "Customers",
    "Suppliers",
    "Purchase",
    "Inventory",
    "Expenses",
    "Projects",
    "Payments",
    "Sales",
    "Reports",
    "Account",
    "Asset Register",
    "Payroll",
    "Investments",
    "Admin",
  ],
  services: [
    "Dashboard",
    "Attendance",
    "Suppliers",
    "Purchase",
    "Customers",
    "Account",
    "Audit",
    "Expenses",
    "Asset Register",
    "Reports",
    "Invoices",
    "Sales",
    "Settings",
    "Inventory",
    "Admin",
    "Payments",
    "Payroll",
    "Investments",
  ],
  recycling: [
    "Dashboard",
    "Attendance",
    "Production",
    // "Sales",
    "Customers",
    "Suppliers",
    "Audit",
    "Account",
    "Expenses",
    "Asset Register",
    "Reports",
    "Invoices",
    "Settings",
    "Admin",
    "Payroll",
    "Investments",
    "Payments",
  ],
  retailers: [
    "Dashboard",
    "Attendance",
    "Inventory",
    "Sales",
    "Purchase",
    "Expenses",
    "Account",
    "Audit",
    "Asset Register",
    "Reports",
    "Invoices",
    "Settings",
    "Admin",
    "HR Management",
    "Payroll",
    "Investments",
    "Payments",
  ],
  manufacturing: [
    "Dashboard",
    "Attendance",
    "Inventory",
    "Production",
    "Projects",
    "Purchase",
    "Customers",
    "Suppliers",
    "Sales",
    "Account",
    "Audit",
    "Expenses",
    "Asset Register",
    "Reports",
    "Invoices",
    "Settings",
    "Admin",
    "HR Management",
    "Payroll",
    "Investments",
    "Payments",
  ],
};

export const appType = [
  "services",
  "retailers",
  "recycling",
  "manufacturing",
  "contractors",
];

/** Map NGO onto contractors so Grants/Projects appear. */
export function getAppTypesForBusiness(businessType) {
  const validTypes = parseBusinessTypes(businessType)
    .map((type) => (type === "ngo" ? "contractors" : type))
    .filter((type) => appTypeAccess[type]);
  return validTypes.length ? validTypes : ["retailers"];
}

export function getSidebarByAppType(appType) {
  const allowedTitles = appTypeAccess[appType] || [];

  return modules
    .filter((module) => allowedTitles.includes(module.title)) // only allowed parent modules
    .map((module) => {
      if (!module.items) return module;

      const filteredItems = module.items.filter(
        (item) => !item.access || item.access.includes(appType),
      );

      return {
        ...module,
        items: filteredItems,
      };
    })
    .filter((module) => {
      // Keep module if it has items or no items needed
      return !module.items || module.items.length > 0;
    });
}

/** Merge sidebar modules for comma-separated `business.business_type`. */
export function getMergedSidebarForBusiness(businessType) {
  const types = getAppTypesForBusiness(businessType);

  const allModulesMap = new Map();
  for (const type of types) {
    for (const module of getSidebarByAppType(type)) {
      const existing = allModulesMap.get(module.title);
      if (!existing) {
        allModulesMap.set(module.title, {
          ...module,
          items: module.items ? [...module.items] : undefined,
        });
        continue;
      }
      if (!module.items?.length) continue;
      const existingItems = existing.items || [];
      const mergedItems = [...existingItems];
      for (const newItem of module.items) {
        if (!existingItems.some((item) => item.url === newItem.url)) {
          mergedItems.push(newItem);
        }
      }
      existing.items = mergedItems;
    }
  }

  return Array.from(allModulesMap.values());
}
