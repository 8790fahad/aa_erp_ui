import React, { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import { useLocation } from "react-router-dom";
import { _fetchApi, _postApi, _putApi } from "@/redux/actions/api";
import { toast } from "sonner";
import {
  Search,
  Plus,
  Eye,
  CheckCircle,
  XCircle,
  Clock,
  Banknote,
  User,
  Settings,
  MoreVertical,
  Filter,
  X,
  CreditCard,
  HandCoins,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Edit,
  Download,
} from "lucide-react";
import * as XLSX from "xlsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import TypeaheadCustom from "@/common/Custom/TypeaheadCustom";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

import {
  formatNumberWithCommas,
  parseFormattedNumber
} from "@/utils/numberUtils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getAaBrandColors } from "@/lib/aaBrand";

const inputClass =
  "h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-[var(--aa-accent)] focus:ring-1 focus:ring-[var(--aa-accent)]";
const labelClass = "text-xs font-medium text-slate-600";
const hintClass = "text-[11px] text-slate-400";
const sheetContentClass =
  "!inset-y-0 !right-0 !left-auto flex h-full w-full max-w-full flex-col gap-0 overflow-hidden border-l border-slate-200 p-0 data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:!max-w-lg [&>button]:text-white [&>button]:opacity-80 [&>button]:hover:bg-white/10 [&>button]:hover:opacity-100";
const sheetHeaderClass =
  "shrink-0 space-y-1 border-b border-white/10 bg-[var(--aa-navy,#1a2d5e)] px-5 py-4 pr-12 text-left";
const DEFAULT_RECEIVABLE_SETUP = "Default loan receivable";
const STAFF_LOAN_RECEIVABLE_HEAD = "112104";
const STAFF_LOAN_RECEIVABLE_NAME = "Staff Advances and Imprests";

const sheetFooterClass =
  "shrink-0 border-t border-slate-200 bg-slate-50 px-5 py-4 flex flex-wrap justify-end gap-2";

function currentYearMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function toYearMonth(dateVal) {
  if (!dateVal) return "";
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function principalInputValue(value) {
  const num = Number(String(value ?? "").replace(/,/g, ""));
  if (!Number.isFinite(num) || num <= 0) return "";
  return formatNumberWithCommas(num.toFixed(2));
}

function formatAppliesFrom(dateVal) {
  const ym = toYearMonth(dateVal);
  if (!ym) return "—";
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
  });
}

const emptyLoanForm = () => ({
  amount: "",
  profit: "",
  purpose: "",
  repaymentMethod: "Salary Deduction",
  durationMonths: "1",
  startMonth: currentYearMonth(),
});

const loanDue = (loan) =>
  parseFloat(loan?.amount || 0) + parseFloat(loan?.profit || 0);

const investmentPrincipal = (person) =>
  Number(person?.investmentOpeningBalance) || 0;

const investmentCurrentBalance = (person) => {
  const current = Number(person?.investmentCurrentBalance);
  if (Number.isFinite(current)) return current;
  return investmentPrincipal(person);
};

const loanBalance = (loan) =>
  loanDue(loan) - parseFloat(loan?.amountPaid || 0);

const LoanManagement = () => {
  const { pathname } = useLocation();
  const isInvestmentPage = pathname.includes("/investments");
  const { user, activeBusiness } = useSelector((state) => state.auth);
  const facilityId = activeBusiness?.id || user?.facilityId;
  const {
    primaryColor,
    secondaryColor,
    accentColor,
    headerGradient: brandHeaderGradient,
    brandButtonStyle: brandBtn,
    appColorStyle: brandAppStyle,
  } = getAaBrandColors();
  const headerGradient = brandHeaderGradient;
  const brandButtonStyle = brandBtn;
  const appColorStyle = brandAppStyle;

  const [loans, setLoans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [investmentPage, setInvestmentPage] = useState(1);
  const [investmentPages, setInvestmentPages] = useState(1);
  const [investmentTotal, setInvestmentTotal] = useState(0);
  const [investmentTotals, setInvestmentTotals] = useState({
    principal: 0,
    currentBalance: 0,
  });
  const [selectedStatus, setSelectedStatus] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  
  const [employees, setEmployees] = useState([]);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [associatePanelOpen, setAssociatePanelOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [loanSetups, setLoanSetups] = useState([]);
  const [settingsAccount, setSettingsAccount] = useState(null);
  const [settingsProfitAccount, setSettingsProfitAccount] = useState(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingAssociate, setSavingAssociate] = useState(false);
  const [associateForm, setAssociateForm] = useState({
    firstName: "",
    lastName: "",
    contactInfo: "",
  });
  const [investmentPerson, setInvestmentPerson] = useState(null);
  const [investmentAmount, setInvestmentAmount] = useState("");
  const [investmentDate, setInvestmentDate] = useState(
    () => new Date().toISOString().slice(0, 10),
  );
  const [investmentAccount, setInvestmentAccount] = useState(null);
  const [investmentPayMode, setInvestmentPayMode] = useState("equity");
  const [investmentPayBank, setInvestmentPayBank] = useState(null);
  const [investmentPayCash, setInvestmentPayCash] = useState(null);
  const [investmentPayOther, setInvestmentPayOther] = useState(null);
  const [investmentCheque, setInvestmentCheque] = useState("");
  const [entryOpen, setEntryOpen] = useState(true);
  const [savingInvestment, setSavingInvestment] = useState(false);
  const [showNewInvestment, setShowNewInvestment] = useState(false);
  const [newInvestmentMode, setNewInvestmentMode] = useState("new");
  const [newInvestmentPerson, setNewInvestmentPerson] = useState(null);
  const [receiptAmount, setReceiptAmount] = useState("");
  const [receiptDate, setReceiptDate] = useState(
    () => new Date().toISOString().slice(0, 10),
  );
  const [receiptMode, setReceiptMode] = useState("");
  const [receiptAccount, setReceiptAccount] = useState("");
  const [receiptProfit, setReceiptProfit] = useState("");
  const [receiptProfitAccount, setReceiptProfitAccount] = useState(null);
  const [savingReceipt, setSavingReceipt] = useState(false);

  const [chartAccounts, setChartAccounts] = useState([]);
  const [selectedReceivable, setSelectedReceivable] = useState(null);

  const [bankAccounts, setBankAccounts] = useState([]);
  const [cashAccounts, setCashAccounts] = useState([]);

  // States for Modals
  const [viewLoanId, setViewLoanId] = useState(null);
  const [viewLoanData, setViewLoanData] = useState(null);
  const [showRepaymentForm, setShowRepaymentForm] = useState(false);
  const [repaymentLoading, setRepaymentLoading] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editingLoanId, setEditingLoanId] = useState(null);
  
  const [showApproveModal, setShowApproveModal] = useState(null);
  const [approvalLoading, setApprovalLoading] = useState(false);
  const [showAccountingTreatment, setShowAccountingTreatment] = useState(false);
  const [loanReferencePreview, setLoanReferencePreview] = useState("");
  const [loanReferenceLoading, setLoanReferenceLoading] = useState(false);
  const [scheduleDraft, setScheduleDraft] = useState({
    repaymentMethod: "Salary Deduction",
    durationMonths: "1",
    startMonth: currentYearMonth(),
  });
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Payment state (request form + approve/repay modals)
  const [paymentMode, setPaymentMode] = useState("bank");
  const [selectedBank, setSelectedBank] = useState(null);
  const [selectedCash, setSelectedCash] = useState(null);
  const [selectedOther, setSelectedOther] = useState(null);
  const [repaymentAmount, setRepaymentAmount] = useState("");
  const [repaymentProfit, setRepaymentProfit] = useState("");
  const [paymentRef, setPaymentRef] = useState("");
  const [chequeNumber, setChequeNumber] = useState("");

  const [formData, setFormData] = useState(emptyLoanForm);

  const resetPaymentSelection = () => {
    setPaymentMode("bank");
    setSelectedBank(null);
    setSelectedCash(null);
    setSelectedOther(null);
    setPaymentRef("");
    setChequeNumber("");
  };

  const resolvePaymentHeads = () => {
    const bankHead =
      selectedBank?.account_code ||
      selectedBank?.head ||
      selectedBank?.code ||
      null;
    const cashHead =
      selectedCash?.head || selectedCash?.code || selectedCash?.account_code || null;
    const otherHead =
      selectedOther?.head ||
      selectedOther?.code ||
      selectedOther?.account_code ||
      null;
    return { bankHead, cashHead, otherHead };
  };

  const applyLoanPaymentSelection = (loan) => {
    const mode = loan?.paymentMode || "bank";
    setPaymentMode(mode);
    setChequeNumber(loan?.chequeNumber || "");
    setSelectedBank(null);
    setSelectedCash(null);
    setSelectedOther(null);
    if (mode === "cash") {
      const cash =
        cashAccounts.find(
          (a) =>
            a.head === loan.cashHead ||
            a.code === loan.cashHead ||
            a.account_code === loan.cashHead
        ) || null;
      setSelectedCash(cash);
    } else if (mode === "others") {
      const other =
        chartAccounts.find(
          (a) =>
            a.head === loan.bankHead ||
            a.code === loan.bankHead ||
            a.account_code === loan.bankHead
        ) || (loan.bankHead ? { head: loan.bankHead, description: loan.bankHead } : null);
      setSelectedOther(other);
    } else {
      const bank =
        bankAccounts.find(
          (a) =>
            a.account_code === loan.bankHead ||
            a.head === loan.bankHead ||
            a.code === loan.bankHead
        ) || null;
      setSelectedBank(bank);
    }
  };

  const selectPaymentMode = (m) => {
    setPaymentMode(m);
    if (m === "cash") {
      setSelectedBank(null);
      setSelectedOther(null);
    } else if (m === "others") {
      setSelectedBank(null);
      setSelectedCash(null);
    } else {
      setSelectedCash(null);
      setSelectedOther(null);
    }
  };

  useEffect(() => {
    if (!facilityId) return;
    fetchChartAccounts();
    fetchLoanSetups();
    fetchBankAccounts();
    fetchCashAccounts();
    if (!isInvestmentPage) {
      fetchLoans();
      fetchEmployees();
    }
  }, [facilityId, isInvestmentPage]);

  useEffect(() => {
    if (!isInvestmentPage || !facilityId) return;
    const delay = String(searchTerm || "").trim() ? 300 : 0;
    const handle = setTimeout(() => {
      fetchInvestments(investmentPage, searchTerm);
    }, delay);
    return () => clearTimeout(handle);
  }, [isInvestmentPage, facilityId, investmentPage, searchTerm]);

  useEffect(() => {
    if ((associatePanelOpen || showNewInvestment) && facilityId) fetchEmployees();
  }, [associatePanelOpen, showNewInvestment, facilityId]);

  useEffect(() => {
    if (!showForm || !facilityId || editMode) {
      if (!showForm) setLoanReferencePreview("");
      return;
    }
    setLoanReferenceLoading(true);
    _fetchApi(
      `/api/hr/loans/next-reference?facilityId=${facilityId}`,
      (data) => {
        if (data.success) setLoanReferencePreview(data.data?.reference || "");
        setLoanReferenceLoading(false);
      },
      () => {
        setLoanReferencePreview("");
        setLoanReferenceLoading(false);
      },
    );
  }, [showForm, facilityId, editMode]);

  const fetchLoans = () => {
    setLoading(true);
    _fetchApi(
      `/api/hr/loans?facilityId=${facilityId}`,
      (data) => {
        if (data.success) setLoans(data.data);
        setLoading(false);
      },
      (error) => {
        toast.error("Error fetching loans");
        setLoading(false);
      }
    );
  };

  const fetchEmployees = () => {
    _fetchApi(
      `/api/hr/employees?facilityId=${facilityId}&limit=100&includeInvestment=0`,
      (data) => {
        if (data.success) setEmployees(data.data.employees || []);
      },
      (error) => console.error("Error fetching employees:", error)
    );
  };

  const fetchInvestments = (page = investmentPage, search = searchTerm) => {
    setLoading(true);
    const params = new URLSearchParams({
      facilityId,
      investors: "1",
      page: String(page),
      limit: "15",
      search: String(search || "").trim(),
    });
    _fetchApi(
      `/api/hr/employees?${params.toString()}`,
      (data) => {
        setLoading(false);
        if (!data.success) {
          toast.error(data.message || "Could not load investments");
          return;
        }
        setEmployees(data.data.employees || []);
        const pagination = data.data.pagination || {};
        setInvestmentPages(pagination.pages || 1);
        setInvestmentTotal(pagination.total || 0);
        setInvestmentTotals(
          data.data.totals || { principal: 0, currentBalance: 0 },
        );
      },
      () => {
        setLoading(false);
        toast.error("Could not load investments");
      },
    );
  };

  const accountHead = (account) =>
    String(account?.head || account?.code || account?.account_code || "");

  const investmentCreditAccount = () => {
    if (investmentPayMode === "cash") return investmentPayCash;
    if (investmentPayMode === "others") return investmentPayOther;
    if (investmentPayMode === "bank" || investmentPayMode === "cheque") {
      return investmentPayBank;
    }
    const code = String(activeBusiness?.opening_balance_equity || "");
    return (
      chartAccounts.find((account) => accountHead(account) === code) ||
      (code ? { head: code, description: "Opening Balance Equity" } : null)
    );
  };

  const investmentCreditHead = () => accountHead(investmentCreditAccount());

  const investmentCreditLabel = () => {
    const account = investmentCreditAccount();
    if (!account) {
      if (investmentPayMode === "others") return "Select an account head";
      if (investmentPayMode === "cash") return "Select a cash account";
      if (investmentPayMode === "bank" || investmentPayMode === "cheque") {
        return "Select a bank account";
      }
      return "Opening Balance Equity";
    }
    const code = accountHead(account);
    const name =
      account.description ||
      account.account_name ||
      account.name ||
      (investmentPayMode === "equity" ? "Opening Balance Equity" : "Account");
    return code ? `${code} — ${name}` : name;
  };

  const findSetupAccount = (field, accounts = chartAccounts, setups = loanSetups) => {
    const named = setups.find((setup) => setup.name === DEFAULT_RECEIVABLE_SETUP);
    const setup = named || setups.find((row) => row?.[field]) || setups[0];
    const code = String(setup?.[field] || "").trim();
    if (!code) return null;
    return (
      accounts.find((account) => accountHead(account) === code) || {
        head: code,
        code,
        description: setup?.name || "From Settings",
      }
    );
  };

  const accountChoices = (preferred) => {
    const extras = [preferred, selectedReceivable, settingsAccount].filter(Boolean);
    const seen = new Set(chartAccounts.map((account) => accountHead(account)));
    const missing = [];
    extras.forEach((account) => {
      const code = accountHead(account);
      if (!code || seen.has(code)) return;
      seen.add(code);
      missing.push(account);
    });
    return [...missing, ...chartAccounts];
  };

  const findStaffLoanReceivable = (accounts = chartAccounts) =>
    accounts.find(
      (account) => accountHead(account) === STAFF_LOAN_RECEIVABLE_HEAD,
    ) || {
      head: STAFF_LOAN_RECEIVABLE_HEAD,
      code: STAFF_LOAN_RECEIVABLE_HEAD,
      description: STAFF_LOAN_RECEIVABLE_NAME,
    };

  const findDefaultReceivable = (accounts = chartAccounts, setups = loanSetups) =>
    findStaffLoanReceivable(accounts) ||
    findSetupAccount("receivableHead", accounts, setups);

  const findDefaultProfit = (accounts = chartAccounts, setups = loanSetups) =>
    findSetupAccount("profitHead", accounts, setups);

  const applyDefaultReceivable = () => {
    setSelectedReceivable(findDefaultReceivable());
  };

  const fetchLoanSetups = () => {
    _fetchApi(
      `/api/hr/loan-setups?facilityId=${facilityId}`,
      (data) => {
        if (data.success) setLoanSetups(data.data || []);
      },
      (error) => console.error("Error fetching loan setups:", error),
    );
  };

  const fetchChartAccounts = () => {
    _postApi(
      `/account/chart-of-account?query_type=select`,
      { facilityId },
      (data) => {
        if (data.success) setChartAccounts(data.results || []);
      },
      (error) => console.error("Error fetching chart of accounts:", error)
    );
  };

  const fetchBankAccounts = () => {
    _fetchApi(
      `/api/get/bank-accounts?facilityId=${facilityId}`,
      (data) => {
        if (data.success) setBankAccounts(data.results || []);
      },
      (error) => console.error("Error fetching bank accounts:", error)
    );
  };

  const fetchCashAccounts = () => {
    _postApi(
      `/inventory/product-list?query_type=cash`,
      { facilityId },
      (data) => {
        if (data.success) setCashAccounts(data.results || []);
      },
      (error) => console.error("Error fetching cash accounts:", error)
    );
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
    }).format(amount || 0);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const isBusinessAssociate = (person) =>
    person?.contractType === "Business Associate";

  const selectLoanPerson = (person) => {
    setSelectedEmployee(person);
    if (isBusinessAssociate(person)) {
      setFormData((prev) => ({ ...prev, repaymentMethod: "Self" }));
    }
  };

  const openReceivableSettings = () => {
    setSettingsAccount(findDefaultReceivable());
    setSettingsProfitAccount(findDefaultProfit());
    setSettingsOpen(true);
  };

  const saveReceivableSetting = () => {
    const head = accountHead(settingsAccount);
    if (!head) return toast.error("Select the loan receivable account");
    setSavingSettings(true);
    const existing = loanSetups.find((setup) => setup.name === DEFAULT_RECEIVABLE_SETUP);
    const payload = {
      name: DEFAULT_RECEIVABLE_SETUP,
      description: "Default account debited when a loan is disbursed",
      receivableHead: head,
      profitHead: accountHead(settingsProfitAccount),
      facilityId,
      userId: user?.id,
    };
    const onDone = (data) => {
      setSavingSettings(false);
      if (!data.success) {
        toast.error(data.message || "Could not save the default account");
        return;
      }
      toast.success("Default loan receivable account saved");
      setSelectedReceivable(settingsAccount);
      setSettingsOpen(false);
      fetchLoanSetups();
    };
    const onFail = () => {
      setSavingSettings(false);
      toast.error("Could not save the default account");
    };
    if (existing?.id) {
      _putApi(`/api/hr/loan-setups/${existing.id}`, payload, onDone, onFail);
    } else {
      _postApi("/api/hr/loan-setups", payload, onDone, onFail);
    }
  };

  const saveBusinessAssociate = () => {
    const firstName = associateForm.firstName.trim();
    const lastName = associateForm.lastName.trim();
    const contactInfo = associateForm.contactInfo.trim();
    if (!firstName || !lastName) {
      return toast.error("Enter the associate's first and last name");
    }
    if (!contactInfo) return toast.error("Enter a phone number");
    setSavingAssociate(true);
    _postApi(
      "/api/hr/employees",
      {
        firstName,
        lastName,
        contactInfo,
        contractType: "Business Associate",
        designation: "Business Associate",
        gender: "Other",
        facilityId,
        createdBy: user?.id,
      },
      (data) => {
        setSavingAssociate(false);
        if (!data.success) {
          toast.error(data.message || "Could not add the investment");
          return;
        }
        toast.success("Investment registered");
        setAssociateForm({ firstName: "", lastName: "", contactInfo: "" });
        fetchEmployees();
        if (isInvestmentPage) fetchInvestments(investmentPage, searchTerm);
      },
      () => {
        setSavingAssociate(false);
        toast.error("Could not add the investment");
      },
    );
  };

  const resetNewInvestmentForm = () => {
    setNewInvestmentMode("new");
    setNewInvestmentPerson(null);
    setAssociateForm({ firstName: "", lastName: "", contactInfo: "" });
    setInvestmentAmount("");
    setInvestmentDate(new Date().toISOString().slice(0, 10));
    setInvestmentAccount(null);
    setInvestmentPayMode("equity");
    setInvestmentPayBank(null);
    setInvestmentPayCash(null);
    setInvestmentPayOther(null);
    setInvestmentCheque("");
  };

  const openNewInvestment = () => {
    setAssociatePanelOpen(false);
    setInvestmentPerson(null);
    resetNewInvestmentForm();
    setShowNewInvestment(true);
    fetchEmployees();
    fetchChartAccounts();
    fetchLoanSetups();
    fetchBankAccounts();
    fetchCashAccounts();
  };

  const closeNewInvestment = () => {
    setShowNewInvestment(false);
    resetNewInvestmentForm();
    setSavingInvestment(false);
    setSavingAssociate(false);
  };

  const applyPostedInvestment = (person, posted) => {
    if (!person?.id) return;
    setEmployees((rows) => {
      const exists = rows.some((row) => row.id === person.id);
      const next = posted ? { ...person, ...posted } : person;
      if (exists) {
        return rows.map((row) => (row.id === person.id ? { ...row, ...next } : row));
      }
      return [next, ...rows];
    });
  };

  const postNewInvestmentBalance = (person, onDone) => {
    const amount = parseFloat(parseFormattedNumber(investmentAmount));
    const head =
      investmentAccount?.head ||
      investmentAccount?.code ||
      investmentAccount?.account_code;
    if (!Number.isFinite(amount) || amount <= 0) {
      return toast.error("Enter the investment amount");
    }
    if (!head) {
      return toast.error("Select the investment account");
    }
    if (!investmentDate) {
      return toast.error("Enter the date");
    }
    const creditHead = investmentCreditHead();
    if (investmentPayMode !== "equity" && !creditHead) {
      return toast.error(
        investmentPayMode === "others"
          ? "Select the account head to credit"
          : "Select the account for this mode of payment",
      );
    }
    if (investmentPayMode === "cheque" && !String(investmentCheque || "").trim()) {
      return toast.error("Enter the cheque number");
    }
    setSavingInvestment(true);
    _postApi(
      `/api/hr/employees/${person.id}/investment-opening-balance`,
      {
        facilityId,
        amount,
        asOfDate: investmentDate,
        investmentHead: head,
        creditHead: creditHead || undefined,
        paymentMode: investmentPayMode,
        chequeNumber:
          investmentPayMode === "cheque" ? String(investmentCheque).trim() : null,
        userId: user?.id,
      },
      (data) => {
        setSavingInvestment(false);
        if (!data.success) {
          toast.error(data.message || "Could not post the investment");
          return;
        }
        applyPostedInvestment(person, data.data);
        toast.success(data.message || "Investment created");
        if (isInvestmentPage) fetchInvestments(investmentPage, searchTerm);
        if (onDone) onDone(data);
      },
      (err) => {
        setSavingInvestment(false);
        toast.error(err?.message || "Could not post the investment");
      },
    );
  };

  const createNewInvestment = () => {
    const amount = parseFloat(parseFormattedNumber(investmentAmount));
    const head =
      investmentAccount?.head ||
      investmentAccount?.code ||
      investmentAccount?.account_code;
    if (!Number.isFinite(amount) || amount <= 0) {
      return toast.error("Enter the investment amount");
    }
    if (!head) {
      return toast.error("Select the investment account");
    }
    if (!investmentDate) {
      return toast.error("Enter the date");
    }

    if (newInvestmentMode === "existing") {
      if (!newInvestmentPerson?.id) {
        return toast.error("Select the beneficiary");
      }
      postNewInvestmentBalance(newInvestmentPerson, closeNewInvestment);
      return;
    }

    const firstName = associateForm.firstName.trim();
    const lastName = associateForm.lastName.trim();
    const contactInfo = associateForm.contactInfo.trim();
    if (!firstName || !lastName) {
      return toast.error("Enter the beneficiary's first and last name");
    }
    if (!contactInfo) return toast.error("Enter a phone number");

    setSavingAssociate(true);
    _postApi(
      "/api/hr/employees",
      {
        firstName,
        lastName,
        contactInfo,
        contractType: "Business Associate",
        designation: "Business Associate",
        gender: "Other",
        facilityId,
        createdBy: user?.id,
      },
      (data) => {
        setSavingAssociate(false);
        if (!data.success || !data.data?.id) {
          toast.error(data.message || "Could not add the beneficiary");
          return;
        }
        applyPostedInvestment(data.data);
        postNewInvestmentBalance(data.data, closeNewInvestment);
      },
      () => {
        setSavingAssociate(false);
        toast.error("Could not add the beneficiary");
      },
    );
  };

  const openInvestmentBalance = (person) => {
    setShowNewInvestment(false);
    setAssociatePanelOpen(true);
    setInvestmentPerson(person);
    fetchChartAccounts();
    fetchLoanSetups();
    fetchBankAccounts();
    fetchCashAccounts();
    setInvestmentAmount(principalInputValue(person.investmentOpeningBalance));
    setInvestmentDate(
      person.investmentOpeningDate
        ? String(person.investmentOpeningDate).slice(0, 10)
        : new Date().toISOString().slice(0, 10),
    );
    const head = person.investmentAccountHead;
    const found = head
      ? chartAccounts.find(
          (account) => String(account.head || account.code) === String(head),
        )
      : null;
    setInvestmentAccount(found || null);
    setReceiptAmount("");
    setReceiptDate(new Date().toISOString().slice(0, 10));
    setReceiptMode("");
    setReceiptAccount("");
    setReceiptProfit("");
    setReceiptProfitAccount(findDefaultProfit());
  };

  const openInvestmentReceipt = (person) => {
    openInvestmentBalance(person);
    window.setTimeout(() => {
      document.getElementById("investment-receive")?.scrollIntoView({
        block: "start",
      });
    }, 80);
  };

  useEffect(() => {
    if (!investmentPerson?.id) return;
    const fresh =
      employees.find((row) => row.id === investmentPerson.id) ||
      investmentPerson;
    const saved = principalInputValue(fresh.investmentOpeningBalance);
    if (!saved) return;
    setInvestmentAmount((current) => {
      const currentNum = Number(parseFormattedNumber(current));
      if (currentNum > 0) return current;
      return saved;
    });
  }, [employees, investmentPerson]);

  const saveInvestmentBalance = () => {
    if (!investmentPerson) return;
    const amount = parseFloat(parseFormattedNumber(investmentAmount));
    if (!Number.isFinite(amount) || amount <= 0) {
      return toast.error("Enter the investment opening balance");
    }
    const head =
      investmentAccount?.head ||
      investmentAccount?.code ||
      investmentAccount?.account_code;
    if (!head) {
      return toast.error("Select the investment account");
    }
    const creditHead = investmentCreditHead();
    if (investmentPayMode !== "equity" && !creditHead) {
      return toast.error(
        investmentPayMode === "others"
          ? "Select the account head to credit"
          : "Select the account for this mode of payment",
      );
    }
    if (investmentPayMode === "cheque" && !String(investmentCheque || "").trim()) {
      return toast.error("Enter the cheque number");
    }
    setSavingInvestment(true);
    _postApi(
      `/api/hr/employees/${investmentPerson.id}/investment-opening-balance`,
      {
        facilityId,
        amount,
        asOfDate: investmentDate,
        investmentHead: head,
        creditHead: creditHead || undefined,
        paymentMode: investmentPayMode,
        chequeNumber:
          investmentPayMode === "cheque" ? String(investmentCheque).trim() : null,
        userId: user?.id,
      },
      (data) => {
        setSavingInvestment(false);
        if (!data.success) {
          toast.error(data.message || "Could not post the opening balance");
          return;
        }
        toast.success(
          data.message || "Investment opening balance updated",
        );
        if (isInvestmentPage) fetchInvestments(investmentPage, searchTerm);
        setEmployees((rows) =>
          rows.map((row) =>
            row.id === investmentPerson.id ? { ...row, ...data.data } : row,
          ),
        );
        setInvestmentPerson(null);
      },
      (err) => {
        setSavingInvestment(false);
        toast.error(err?.message || "Could not post the opening balance");
      },
    );
  };

  const receiveInvestmentPayment = () => {
    if (!investmentPerson?.id) return;
    const amount = parseFloat(parseFormattedNumber(receiptAmount));
    const outstanding = investmentCurrentBalance(investmentPerson);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Enter the amount received");
      return;
    }
    if (amount > outstanding + 0.009) {
      toast.error("Amount cannot exceed the current balance");
      return;
    }
    if (!receiptDate) {
      toast.error("Enter the date");
      return;
    }
    if (!receiptMode || !receiptAccount) {
      toast.error(
        receiptMode === "cash"
          ? "Select the cash account"
          : receiptMode === "bank"
            ? "Select the bank account"
            : "Select where the money was paid into",
      );
      return;
    }
    const profit = parseFloat(parseFormattedNumber(receiptProfit)) || 0;
    if (receiptProfit && (!Number.isFinite(profit) || profit < 0)) {
      toast.error("Enter a valid profit amount");
      return;
    }
    const profitHead = accountHead(receiptProfitAccount);
    if (profit > 0 && !profitHead) {
      toast.error("Select the profit account");
      return;
    }
    setSavingReceipt(true);
    _postApi(
      `/api/hr/employees/${investmentPerson.id}/investment-receipt`,
      {
        facilityId,
        amount,
        profit,
        profitHead: profit > 0 ? profitHead : null,
        transaction_date: receiptDate,
        accountCode: receiptAccount,
        userId: user?.id,
      },
      (data) => {
        setSavingReceipt(false);
        if (!data.success) {
          toast.error(data.message || "Could not record the payment");
          return;
        }
        toast.success(data.message || "Payment received");
        if (isInvestmentPage) fetchInvestments(investmentPage, searchTerm);
        const nextBalance = data.data?.investmentCurrentBalance;
        setEmployees((rows) =>
          rows.map((row) =>
            row.id === investmentPerson.id
              ? {
                  ...row,
                  investmentCurrentBalance:
                    nextBalance != null ? nextBalance : row.investmentCurrentBalance,
                }
              : row,
          ),
        );
        setInvestmentPerson((person) =>
          person
            ? {
                ...person,
                investmentCurrentBalance:
                  nextBalance != null ? nextBalance : person.investmentCurrentBalance,
              }
            : person,
        );
        setReceiptAmount("");
        setReceiptMode("");
        setReceiptAccount("");
        setReceiptProfit("");
        setReceiptProfitAccount(findDefaultProfit());
      },
      (err) => {
        setSavingReceipt(false);
        toast.error(err?.message || "Could not record the payment");
      },
    );
  };

  const handleSaveLoan = (e) => {
    e.preventDefault();
    if (!selectedEmployee) {
      return toast.error("Select an employee");
    }
    const receivableHead =
      selectedReceivable?.head ||
      selectedReceivable?.code ||
      selectedReceivable?.account_code ||
      null;
    if (!receivableHead) {
      return toast.error("Select the loan receivable account");
    }

    const { bankHead, cashHead, otherHead } = resolvePaymentHeads();
    if (paymentMode === "cash" && !cashHead) {
      return toast.error("Select the cash account to pay from");
    }
    if ((paymentMode === "bank" || paymentMode === "cheque") && !bankHead) {
      return toast.error("Select the bank account to pay from");
    }
    if (paymentMode === "others" && !otherHead) {
      return toast.error("Select the account head to pay from");
    }
    if (paymentMode === "cheque" && !String(chequeNumber || "").trim()) {
      return toast.error("Enter the cheque number");
    }
    const profitValue = String(formData.profit || "").trim();
    const profit = profitValue ? parseFloat(profitValue) : 0;
    if (profitValue && (!Number.isFinite(profit) || profit < 0)) {
      return toast.error("Enter a valid profit amount");
    }
    const profitHead = accountHead(findDefaultProfit());
    if (profit > 0 && !profitHead) {
      return toast.error("Set the loan profit account in Settings first");
    }
    if (
      formData.repaymentMethod !== "Self" &&
      !/^\d{4}-\d{2}$/.test(String(formData.startMonth || ""))
    ) {
      return toast.error("Select the month when the loan starts applying");
    }

    setSubmitting(true);
    const requestData = {
      ...formData,
      purpose: formData.purpose || undefined,
      amount: parseFloat(formData.amount),
      profit,
      profitHead: profit > 0 ? profitHead : null,
      durationMonths: parseInt(formData.durationMonths),
      startMonth:
        formData.repaymentMethod === "Self"
          ? undefined
          : formData.startMonth,
      employeeId: selectedEmployee.id,
      receivableHead,
      paymentMode,
      bankHead:
        paymentMode === "cash"
          ? null
          : paymentMode === "others"
            ? otherHead
            : bankHead,
      cashHead: paymentMode === "cash" ? cashHead : null,
      chequeNumber: paymentMode === "cheque" ? String(chequeNumber).trim() : null,
      postDisbursement: !editMode,
      facilityId,
      userId: user?.id
    };

    if (editMode) {
      _putApi(
        `/api/hr/loans/${editingLoanId}`,
        requestData,
        (data) => {
          if (data.success) {
            toast.success("Loan request updated");
            handleCloseForm();
            fetchLoans();
          } else {
            toast.error(data.message || "Error updating loan");
          }
          setSubmitting(false);
        },
        (error) => {
          toast.error("Network error updating loan");
          setSubmitting(false);
        }
      );
    } else {
      _postApi(
        "/api/hr/loans",
        requestData,
        (data) => {
          if (data.success) {
            toast.success(data.message || "Loan disbursed and posted to ledger");
            handleCloseForm();
            fetchLoans();
          } else {
            toast.error(data.message || "Error recording loan");
          }
          setSubmitting(false);
        },
        (error) => {
          toast.error("Network error saving loan");
          setSubmitting(false);
        }
      );
    }
  };

  const handleEditLoan = (loan) => {
    setEditMode(true);
    setEditingLoanId(loan.id);
    setFormData({
      amount: loan.amount.toString(),
      profit: parseFloat(loan.profit) > 0 ? String(loan.profit) : "",
      purpose: loan.purpose,
      repaymentMethod: loan.repaymentMethod || "Salary Deduction",
      durationMonths: loan.durationMonths.toString(),
      startMonth: toYearMonth(loan.startDate) || currentYearMonth(),
    });
    const emp = employees.find(e => e.id === loan.employeeId);
    setSelectedEmployee(emp || null);
    const head = loan.receivableHead || loan.setup?.receivableHead;
    const account =
      chartAccounts.find(
        (a) => a.head === head || a.code === head || a.account_code === head,
      ) || (head ? { head, description: head } : null);
    setSelectedReceivable(account);
    applyLoanPaymentSelection(loan);
    setShowForm(true);
  };

  const handleCloseForm = () => {
    setShowForm(false);
    setEditMode(false);
    setEditingLoanId(null);
    setFormData(emptyLoanForm());
    setSelectedEmployee(null);
    setSelectedReceivable(null);
    resetPaymentSelection();
  };

  const openApproveModal = (loan) => {
    applyLoanPaymentSelection(loan);
    setPaymentRef("");
    setChequeNumber("");
    setShowApproveModal(loan);
  };

  const handleApproveLoan = (e) => {
    e.preventDefault();
    const { bankHead, cashHead, otherHead } = resolvePaymentHeads();
    const paymentHead =
      paymentMode === "cash"
        ? cashHead
        : paymentMode === "others"
          ? otherHead
          : bankHead;
    if (!paymentHead) {
      return toast.error(
        paymentMode === "others"
          ? "Select the account head to pay from"
          : `Please select a ${paymentMode} account`
      );
    }
    if (paymentMode === "cheque" && !String(chequeNumber || "").trim()) {
      return toast.error("Enter the cheque number");
    }

    setApprovalLoading(true);
    _putApi(
      `/api/hr/loans/${showApproveModal.id}/status`,
      { 
        status: "Approved", 
        paymentMode,
        bankHead: paymentMode === "cash" ? null : paymentHead,
        cashHead: paymentMode === "cash" ? paymentHead : null,
        reference: paymentRef,
        chequeNumber: paymentMode === 'cheque' ? chequeNumber : null,
        startMonth:
          toYearMonth(showApproveModal.startDate) || currentYearMonth(),
        facilityId, 
        userId: user?.id 
      },
      (data) => {
        if (data.success) {
          toast.success("Loan approved and disbursement recorded");
          setShowApproveModal(null);
          resetPaymentSelection();
          fetchLoans();
        } else {
          toast.error(data.message || "Error approving loan");
        }
        setApprovalLoading(false);
      },
      (error) => {
        toast.error("Error approving loan");
        setApprovalLoading(false);
      }
    );
  };

  const handleRecordRepayment = (e) => {
    e.preventDefault();
    const amount = parseFloat(repaymentAmount);
    if (!amount || amount <= 0) return toast.error("Enter valid amount");

    const outstanding = viewLoanData ? loanBalance(viewLoanData) : 0;
    if (amount > outstanding) {
      return toast.error(
        `Amount cannot exceed outstanding balance (${formatCurrency(outstanding)})`,
      );
    }

    const { bankHead, cashHead, otherHead } = resolvePaymentHeads();
    const paymentHead =
      paymentMode === "cash"
        ? cashHead
        : paymentMode === "others"
          ? otherHead
          : bankHead;
    if (!paymentHead) {
      return toast.error(
        paymentMode === "others"
          ? "Select the account head to receive into"
          : `Select target ${paymentMode} account`
      );
    }
    if (paymentMode === "cheque" && !String(chequeNumber || "").trim()) {
      return toast.error("Enter the cheque number");
    }

    const profitValue = String(repaymentProfit || "").trim();
    const profit = profitValue ? parseFloat(profitValue) : 0;
    if (profitValue && (!Number.isFinite(profit) || profit < 0)) {
      return toast.error("Enter a valid profit amount");
    }
    const profitHead = accountHead(findDefaultProfit());
    if (profit > 0 && !profitHead) {
      return toast.error("Set the loan profit account in Settings first");
    }

    setRepaymentLoading(true);
    _postApi(
      `/api/hr/loans/${viewLoanId}/repayments`,
      {
        amount,
        profit,
        profitHead: profit > 0 ? profitHead : null,
        paymentMethod: "Manual",
        paymentMode,
        bankHead: paymentMode === "cash" ? null : paymentHead,
        cashHead: paymentMode === "cash" ? paymentHead : null,
        chequeNumber: paymentMode === 'cheque' ? String(chequeNumber).trim() : null,
        userId: user?.id,
        facilityId
      },
      (data) => {
        if (data.success) {
          toast.success("Repayment recorded and ledger updated");
          setShowRepaymentForm(false);
          setRepaymentAmount("");
          setRepaymentProfit("");
          resetPaymentSelection();
          handleViewLoan({ id: viewLoanId });
          fetchLoans();
        } else {
          toast.error(data.message || "Failed to record repayment");
        }
        setRepaymentLoading(false);
      },
      (error) => {
        toast.error(error?.message || "Error recording repayment");
        setRepaymentLoading(false);
      }
    );
  };

  const handleUpdateStatus = (loan, newStatus) => {
    if (newStatus === "Approved") {
      openApproveModal(loan);
      return;
    }
    if (window.confirm(`Mark this loan as ${newStatus}?`)) {
      _putApi(
        `/api/hr/loans/${loan.id}/status`,
        { status: newStatus, facilityId, userId: user?.id },
        (data) => {
          if (data.success) {
            toast.success(`Status: ${newStatus}`);
            fetchLoans();
          }
        }
      );
    }
  };

  const handleViewLoan = (loan) => {
    setViewLoanId(loan.id);
    setViewLoanData(null);
    setShowRepaymentForm(false);
    setPaymentMode("bank");
    setSelectedBank(null);
    setSelectedCash(null);
    setSelectedOther(null);
    setChequeNumber("");
    setSavingSchedule(false);
    _fetchApi(`/api/hr/loans/${loan.id}?facilityId=${facilityId}`, (data) => {
      if (data.success) {
        setViewLoanData(data.data);
        setScheduleDraft({
          repaymentMethod: data.data.repaymentMethod || "Salary Deduction",
          durationMonths: String(data.data.durationMonths || 1),
          startMonth:
            toYearMonth(data.data.startDate) || currentYearMonth(),
        });
      }
    });
  };

  const scheduleDirty =
    Boolean(viewLoanData) &&
    (scheduleDraft.repaymentMethod !==
      (viewLoanData.repaymentMethod || "Salary Deduction") ||
      String(scheduleDraft.durationMonths) !==
        String(viewLoanData.durationMonths || 1) ||
      String(scheduleDraft.startMonth || "") !==
        String(toYearMonth(viewLoanData.startDate) || ""));

  const draftMonthlyDeduction = (() => {
    if (!viewLoanData) return 0;
    const outstanding = loanBalance(viewLoanData);
    const months = Math.max(1, parseInt(scheduleDraft.durationMonths, 10) || 1);
    return outstanding > 0 ? outstanding / months : 0;
  })();

  const handleSaveRepaymentSchedule = () => {
    if (!viewLoanData?.id) return;
    if (["Paid Off", "Rejected"].includes(viewLoanData.status)) {
      return toast.error("Cannot update schedule on a closed loan");
    }

    const months = parseInt(scheduleDraft.durationMonths, 10);
    if (!Number.isFinite(months) || months < 1) {
      return toast.error("Duration must be at least 1 month");
    }
    if (
      !["Self", "Salary Deduction"].includes(scheduleDraft.repaymentMethod)
    ) {
      return toast.error("Select a valid repayment method");
    }
    if (
      scheduleDraft.repaymentMethod !== "Self" &&
      !/^\d{4}-\d{2}$/.test(String(scheduleDraft.startMonth || ""))
    ) {
      return toast.error("Select the month when the loan starts applying");
    }
    if (!scheduleDirty) {
      return toast.message("No changes to save");
    }

    setSavingSchedule(true);
    _putApi(
      `/api/hr/loans/${viewLoanData.id}`,
      {
        repaymentMethod: scheduleDraft.repaymentMethod,
        durationMonths: months,
        ...(scheduleDraft.repaymentMethod === "Self"
          ? {}
          : { startMonth: scheduleDraft.startMonth }),
        facilityId,
        userId: user?.id,
      },
      (data) => {
        setSavingSchedule(false);
        if (data.success) {
          toast.success("Repayment schedule saved");
          const updated = data.data || {};
          setViewLoanData((prev) =>
            prev
              ? {
                  ...prev,
                  ...updated,
                  repaymentMethod:
                    updated.repaymentMethod || scheduleDraft.repaymentMethod,
                  durationMonths: updated.durationMonths ?? months,
                  monthlyDeductionAmount:
                    updated.monthlyDeductionAmount ?? draftMonthlyDeduction,
                  startDate: updated.startDate ?? prev.startDate,
                }
              : prev,
          );
          setScheduleDraft({
            repaymentMethod:
              updated.repaymentMethod || scheduleDraft.repaymentMethod,
            durationMonths: String(updated.durationMonths ?? months),
            startMonth:
              toYearMonth(updated.startDate) || scheduleDraft.startMonth,
          });
          fetchLoans();
        } else {
          toast.error(data.message || "Failed to save repayment schedule");
        }
      },
      () => {
        setSavingSchedule(false);
        toast.error("Network error saving repayment schedule");
      },
    );
  };

  const getStatusBadge = (status) => {
    const statusStyles = {
      Investment: "bg-slate-100 text-[var(--aa-navy)] border-slate-200",
      Pending: "bg-amber-50 text-amber-600 border-amber-200",
      Approved: "bg-[color:var(--app-primary)]/10 text-[color:var(--app-primary)] border-[color:var(--app-primary)]/30",
      Repaying: "bg-[color:var(--app-primary)]/10 text-[color:var(--app-primary)] border-[color:var(--app-primary)]/30",
      "Paid Off": "bg-emerald-50 text-emerald-600 border-emerald-200",
      Rejected: "bg-rose-50 text-rose-600 border-rose-200",
    };
    return (
      <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${statusStyles[status] || "bg-gray-50 text-gray-600"}`}>
        {status}
      </span>
    );
  };

  const businessAssociates = employees.filter(isBusinessAssociate);
  const associatesWithoutInvestment = businessAssociates.filter((person) => {
    const principal = investmentPrincipal(person);
    const current = investmentCurrentBalance(person);
    return principal <= 0.009 && Math.abs(current) <= 0.009;
  });

  const openLoanForAssociate = (person) => {
    setAssociatePanelOpen(false);
    setEditMode(false);
    setEditingLoanId(null);
    setFormData({ ...emptyLoanForm(), repaymentMethod: "Self" });
    applyDefaultReceivable();
    resetPaymentSelection();
    selectLoanPerson(person);
    setShowForm(true);
  };

  const pickerOptions = employees.filter(
    (person) => !isBusinessAssociate(person),
  );

  const toInvestmentRow = (person) => {
    const principal = investmentPrincipal(person);
    const current = investmentCurrentBalance(person);
    return {
      id: `investment-${person.id}`,
      isInvestment: true,
      referenceNumber: person.investmentReference || "Opening balance",
      amount: principal,
      profit: 0,
      amountPaid: Math.max(0, principal - current),
      status: "Investment",
      startDate: person.investmentOpeningDate,
      employee: person,
      setup: { name: "Investment opening balance" },
    };
  };

  const investmentLoanRows = businessAssociates
    .filter((person) => {
      const principal = investmentPrincipal(person);
      const current = investmentCurrentBalance(person);
      return principal > 0.009 || Math.abs(current) > 0.009;
    })
    .map(toInvestmentRow);

  const nameMatches = (person, term) =>
    `${person?.firstName || ""} ${person?.lastName || ""}`
      .toLowerCase()
      .includes(String(term || "").toLowerCase());

  const filteredInvestments = investmentLoanRows;

  const filteredStaffLoans = loans.filter((loan) => {
    const matchesSearch = nameMatches(loan.employee, searchTerm);
    const matchesStatus = selectedStatus ? loan.status === selectedStatus : true;
    return matchesSearch && matchesStatus;
  });

  const filteredLoans = isInvestmentPage ? filteredInvestments : filteredStaffLoans;

  const rowAmount = (row) => Number(row.amount) || 0;
  const rowBalance = (row) =>
    row.isInvestment ? investmentCurrentBalance(row.employee) : loanBalance(row);

  const listTotalAmount = isInvestmentPage
    ? Number(investmentTotals.principal) || 0
    : filteredLoans.reduce((sum, row) => sum + rowAmount(row), 0);
  const listTotalBalance = isInvestmentPage
    ? Number(investmentTotals.currentBalance) || 0
    : filteredLoans.reduce((sum, row) => sum + rowBalance(row), 0);

  const downloadList = () => {
    if (!filteredLoans.length) {
      toast.error("Nothing to download");
      return;
    }
    const investmentOnly = filteredLoans.every((row) => row.isInvestment);
    const rows = investmentOnly
      ? filteredLoans.map((row) => ({
          Associate: `${row.employee?.firstName || ""} ${row.employee?.lastName || ""}`.trim(),
          ID: row.employee?.employeeId || "",
          Reference: row.referenceNumber || "",
          Principal: investmentPrincipal(row.employee),
          "Current balance": investmentCurrentBalance(row.employee),
          "As of": row.startDate || "",
          Account: row.employee?.investmentAccountHead || "",
        }))
      : filteredLoans.map((row) => ({
          Name: `${row.employee?.firstName || ""} ${row.employee?.lastName || ""}`.trim(),
          ID: row.employee?.employeeId || "",
          Type: row.isInvestment ? "Investment" : "Loan",
          Reference: row.referenceNumber || "",
          Details: row.setup?.name || "",
          Amount: rowAmount(row),
          Balance: rowBalance(row),
          Status: row.status || "",
        }));
    if (investmentOnly) {
      rows.push({
        Associate: "Total",
        ID: "",
        Reference: "",
        Principal: listTotalAmount,
        "Current balance": listTotalBalance,
        "As of": "",
        Account: "",
      });
    } else {
      rows.push({
        Name: "Total",
        ID: "",
        Type: "",
        Reference: "",
        Details: "",
        Amount: listTotalAmount,
        Balance: listTotalBalance,
        Status: "",
      });
    }
    const sheet = XLSX.utils.json_to_sheet(rows);
    const book = XLSX.utils.book_new();
    const sheetName = investmentOnly ? "Investments" : "Loans";
    XLSX.utils.book_append_sheet(book, sheet, sheetName);
    XLSX.writeFile(
      book,
      `${sheetName}_${new Date().toISOString().slice(0, 10)}.xlsx`,
    );
    toast.success("List downloaded");
  };

  const renderInvestmentPayment = () => (
    <div className="space-y-3 rounded-md border border-slate-200 bg-slate-50/80 p-3">
      <div>
        <label className={labelClass}>Mode of Payment</label>
        <p className={hintClass}>Where the credit is posted</p>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {[
          ["equity", "Opening"],
          ["bank", "Bank"],
          ["cheque", "Cheque"],
          ["cash", "Cash"],
          ["others", "Others"],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setInvestmentPayMode(value);
              if (value !== "cheque") setInvestmentCheque("");
            }}
            className={`rounded-md border py-1.5 text-[10px] font-semibold uppercase tracking-wide ${
              investmentPayMode === value
                ? "border-[var(--aa-navy)] bg-[var(--aa-navy)] text-white"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {investmentPayMode === "equity" ? (
        <p className={hintClass}>Credits Opening Balance Equity.</p>
      ) : investmentPayMode === "others" ? (
        <div className="space-y-1.5">
          <label className={labelClass}>
            Account head <span className="text-red-600">*</span>
          </label>
          <TypeaheadCustom
            options={chartAccounts}
            labelKey={(account) =>
              `${account.head || account.code || ""} ${account.description || account.account_name || ""}`.trim()
            }
            onChange={(items) => setInvestmentPayOther(items[0] || null)}
            placeholder="Select the account head"
            selected={investmentPayOther ? [investmentPayOther] : []}
          />
        </div>
      ) : investmentPayMode === "cash" ? (
        <div className="space-y-1.5">
          <label className={labelClass}>
            Cash account <span className="text-red-600">*</span>
          </label>
          <TypeaheadCustom
            options={cashAccounts}
            labelKey={(account) =>
              `${account.head || account.code || ""} - ${account.description || account.name || "Cash"}`
            }
            onChange={(items) => setInvestmentPayCash(items[0] || null)}
            placeholder="Select cash account"
            selected={investmentPayCash ? [investmentPayCash] : []}
          />
        </div>
      ) : (
        <div className="space-y-1.5">
          <label className={labelClass}>
            Bank account <span className="text-red-600">*</span>
          </label>
          <Select
            value={
              investmentPayBank?.id?.toString() ||
              investmentPayBank?.account_code?.toString() ||
              investmentPayBank?.head?.toString() ||
              ""
            }
            onValueChange={(value) => {
              const account = bankAccounts.find(
                (acc) =>
                  acc.id?.toString() === value ||
                  acc.account_code === value ||
                  acc.head === value,
              );
              setInvestmentPayBank(account || null);
            }}
          >
            <SelectTrigger className="h-10 w-full rounded-md border-slate-300 bg-white text-sm">
              <SelectValue placeholder="Select bank account..." />
            </SelectTrigger>
            <SelectContent className="z-[300]">
              {bankAccounts.map((account) => (
                <SelectItem
                  key={account.id || account.account_code || account.head}
                  value={(
                    account.id ||
                    account.account_code ||
                    account.head
                  ).toString()}
                >
                  {account.account_code || account.head}{" "}
                  {account.account_name || account.name || "Bank Account"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {investmentPayMode === "cheque" ? (
        <div className="space-y-1.5">
          <label className={labelClass}>
            Cheque number <span className="text-red-600">*</span>
          </label>
          <input
            type="text"
            value={investmentCheque}
            onChange={(e) => setInvestmentCheque(e.target.value)}
            placeholder="e.g. 00452189"
            className={inputClass}
          />
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50/50 pb-12" style={appColorStyle}>
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Header Section - Old Style */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
              {isInvestmentPage ? "Investments" : "Loan Management"}
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              {isInvestmentPage
                ? "Business associate investments and opening balances"
                : "Manage staff loans, disbursements, and collections"}
            </p>
          </div>
          
          <div className="flex items-center gap-3">
            {!isInvestmentPage && (
            <div className="flex items-center -space-x-2 mr-4">
               <div className="flex items-center justify-center w-8 h-8 rounded-full border-2 border-white bg-amber-100 text-amber-700 text-xs font-bold z-30" title="Pending">
                 {loans.filter(l => l.status === 'Pending').length}
               </div>
               <div className="flex items-center justify-center w-8 h-8 rounded-full border-2 border-white bg-[color:var(--app-primary)]/15 text-[color:var(--app-primary)] text-xs font-bold z-20" title="Active">
                 {loans.filter(l => l.status === 'Approved' || l.status === 'Repaying').length}
               </div>
               <div className="flex items-center justify-center w-8 h-8 rounded-full border-2 border-white bg-gray-100 text-gray-600 text-xs font-medium z-10 pl-2 pr-2" title="Total">
                 All
               </div>
            </div>
            )}
            {!isInvestmentPage && (
            <Button
              type="button"
              variant="outline"
              onClick={openReceivableSettings}
              className="border-slate-200 bg-white text-[var(--aa-navy)] shadow-sm hover:bg-slate-50"
            >
              <Settings className="w-4 h-4 mr-2" />
              Settings
            </Button>
            )}
            {isInvestmentPage && (
            <Button
              type="button"
              onClick={openNewInvestment}
              className="text-white shadow-sm transition-all hover:opacity-90"
              style={brandButtonStyle}
            >
              <Plus className="w-4 h-4 mr-2" />
              New Investment
            </Button>
            )}
            {!isInvestmentPage && (
            <Button 
              type="button"
              onClick={() => {
                setEditMode(false);
                setEditingLoanId(null);
                setFormData(emptyLoanForm());
                setSelectedEmployee(null);
                applyDefaultReceivable();
                resetPaymentSelection();
                setShowForm(true);
              }}
              className="text-white shadow-sm transition-all hover:opacity-90"
              style={brandButtonStyle}
            >
              <Plus className="w-4 h-4 mr-2" />
              New Loan Request
            </Button>
            )}
          </div>
        </div>

        {/* Filters and Search Bar - Old Style */}
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 mb-6 flex flex-col sm:flex-row gap-4 justify-between items-center relative z-20">
          <div className="relative w-full sm:max-w-md">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search className="h-4 w-4 text-gray-400" />
            </div>
            <input
              type="text"
              className="block w-full pl-10 pr-3 py-2 border border-gray-200 rounded-lg text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[color:var(--app-primary)] focus:border-transparent transition-all bg-gray-50 focus:bg-white"
              placeholder="Search by employee name..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                if (isInvestmentPage) setInvestmentPage(1);
              }}
            />
          </div>
          
          <div className="flex gap-3 w-full sm:w-auto">
            {!isInvestmentPage && (
            <div className="relative">
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
                className="appearance-none bg-gray-50 border border-gray-200 text-gray-700 py-2 pl-4 pr-10 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[color:var(--app-primary)] focus:bg-white transition-all cursor-pointer"
              >
                <option value="">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="Approved">Approved</option>
                <option value="Repaying">Repaying</option>
                <option value="Paid Off">Paid Off</option>
                <option value="Rejected">Rejected</option>
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-500">
                <Filter className="h-3.5 w-3.5" />
              </div>
            </div>
            )}
            
            {(searchTerm || selectedStatus) && (
              <button 
                onClick={() => { setSearchTerm(""); setSelectedStatus(""); setInvestmentPage(1); }}
                className="text-sm text-gray-500 hover:text-gray-700 px-2 transition-colors"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="mb-6 flex flex-col gap-4 rounded-xl border border-gray-100 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                {isInvestmentPage ? "Total principal" : "Total amount"}
              </p>
              <p className="text-lg font-bold text-gray-900">
                {formatCurrency(listTotalAmount)}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                {isInvestmentPage ? "Total current balance" : "Total balance"}
              </p>
              <p className="text-lg font-bold text-orange-600">
                {formatCurrency(listTotalBalance)}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={downloadList}
            className="border-slate-200 bg-white text-[var(--aa-navy)] shadow-sm hover:bg-slate-50"
          >
            <Download className="mr-2 h-4 w-4" />
            Download
          </Button>
        </div>

        {/* Table - Old Style */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden relative z-10">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead>
                <tr className="bg-gray-50/80 border-b border-gray-100">
                  <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Beneficiary
                  </th>
                  <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Reference
                  </th>
                  <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    {isInvestmentPage ? "Details" : "Loan Details"}
                  </th>
                  <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Financial Balance
                  </th>
                  <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th scope="col" className="px-6 py-4 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {loading ? (
                  <tr>
                    <td colSpan="6" className="px-6 py-12 text-center">
                      <div className="flex justify-center">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[color:var(--app-primary)]"></div>
                      </div>
                    </td>
                  </tr>
                ) : filteredLoans.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="px-6 py-16 text-center text-gray-500">
                      <Banknote className="h-12 w-12 mx-auto text-gray-300 mb-3" />
                      <p className="text-lg font-medium text-gray-900">
                        {isInvestmentPage ? "No investments found" : "No loan records found"}
                      </p>
                      {isInvestmentPage && (
                        <Button
                          type="button"
                          onClick={openNewInvestment}
                          className="mt-4 text-white shadow-sm transition-all hover:opacity-90"
                          style={brandButtonStyle}
                        >
                          <Plus className="w-4 h-4 mr-2" />
                          New Investment
                        </Button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredLoans.map((item) => (
                    <tr key={item.id} className="hover:bg-[color:var(--app-primary)]/5 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div className="flex-shrink-0 h-10 w-10">
                            <div className="h-10 w-10 rounded-full bg-[color:var(--app-primary)]/15 border border-[color:var(--app-primary)]/30 flex items-center justify-center">
                              <span className="text-[color:var(--app-primary)] font-semibold text-sm">
                                {item.employee?.firstName?.charAt(0)}{item.employee?.lastName?.charAt(0)}
                              </span>
                            </div>
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-semibold text-gray-900">
                              {item.employee?.firstName} {item.employee?.lastName}
                            </div>
                            <div className="text-xs text-gray-500">
                              #{item.employee?.employeeId}
                              {isBusinessAssociate(item.employee) ? " · Investment" : ""}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-xs font-mono font-semibold text-slate-800">
                          {item.referenceNumber || "—"}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="text-sm font-medium text-gray-900">{item.setup?.name || (item.isInvestment ? "Investment opening balance" : "")}</span>
                          <span className="text-xs text-gray-500 mt-0.5">
                            {item.isInvestment
                              ? `From ${formatAppliesFrom(item.startDate)}`
                              : `${item.durationMonths} Months · From ${formatAppliesFrom(item.startDate)}`}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex flex-col">
                          <span className="text-sm font-bold text-gray-900">{formatCurrency(item.amount)}</span>
                          <span className="text-[10px] text-orange-600 font-bold uppercase tracking-tighter">
                            Bal: {formatCurrency(item.isInvestment ? investmentCurrentBalance(item.employee) : loanBalance(item))}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {getStatusBadge(item.status)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                        <div className="flex items-center justify-end gap-2">
                           {item.isInvestment ? (
                           <DropdownMenu>
                             <DropdownMenuTrigger asChild>
                               <button className="p-2 text-gray-400 hover:text-gray-600 transition-colors">
                                 <MoreVertical size={18} />
                               </button>
                             </DropdownMenuTrigger>
                             <DropdownMenuContent align="end">
                               <DropdownMenuItem onClick={() => openInvestmentBalance(item.employee)}>
                                 <Edit className="w-4 h-4 mr-2" />
                                 Edit
                               </DropdownMenuItem>
                               <DropdownMenuItem onClick={() => openInvestmentReceipt(item.employee)}>
                                 <HandCoins className="w-4 h-4 mr-2" />
                                 Receive
                               </DropdownMenuItem>
                             </DropdownMenuContent>
                           </DropdownMenu>
                           ) : (
                           <button 
                             onClick={() => handleViewLoan(item)}
                             className="p-2 text-gray-400 hover:text-[color:var(--app-primary)] hover:bg-[color:var(--app-primary)]/10 rounded-lg transition-all"
                             title="View Ledger"
                           >
                             <Eye size={18} />
                           </button>
                           )}
                           {item.status === 'Pending' && (
                             <button 
                               onClick={() => handleUpdateStatus(item, "Approved")}
                               className="p-2 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-all"
                               title="Approve"
                             >
                               <CheckCircle size={18} />
                             </button>
                           )}
                           {!item.isInvestment && (
                           <DropdownMenu>
                             <DropdownMenuTrigger asChild>
                               <button className="p-2 text-gray-400 hover:text-gray-600 transition-colors">
                                 <MoreVertical size={18} />
                               </button>
                             </DropdownMenuTrigger>
                             <DropdownMenuContent align="end">
                               <DropdownMenuItem onClick={() => handleViewLoan(item)}>Detailed History</DropdownMenuItem>
                               {item.status === 'Pending' && (
                                 <>
                                   <DropdownMenuItem onClick={() => handleEditLoan(item)} className="text-[color:var(--app-primary)] font-bold focus:text-[color:var(--app-primary)]">
                                     <Edit className="w-4 h-4 mr-2" />
                                     Edit Request
                                   </DropdownMenuItem>
                                   <DropdownMenuItem onClick={() => openApproveModal(item)} className="text-emerald-600 font-bold focus:text-emerald-700">
                                     <CheckCircle className="w-4 h-4 mr-2" />
                                     Approve Loan
                                   </DropdownMenuItem>
                                   <DropdownMenuItem onClick={() => handleUpdateStatus(item, "Rejected")} className="text-red-600">
                                     <XCircle className="w-4 h-4 mr-2" />
                                     Reject Request
                                   </DropdownMenuItem>
                                 </>
                               )}
                             </DropdownMenuContent>
                           </DropdownMenu>
                           )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {!loading && filteredLoans.length > 0 && (
                <tfoot>
                  <tr className="border-t border-gray-200 bg-gray-50">
                    <td colSpan={3} className="px-6 py-4 text-sm font-semibold text-gray-700">
                      Total
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex flex-col">
                        <span className="text-sm font-bold text-gray-900">
                          {formatCurrency(listTotalAmount)}
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-tighter text-orange-600">
                          Bal: {formatCurrency(listTotalBalance)}
                        </span>
                      </div>
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          {isInvestmentPage && investmentTotal > 0 && (
            <div className="flex flex-col gap-3 border-t border-gray-100 px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-gray-500">
                Page {investmentPage} of {investmentPages} · {investmentTotal} investments
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={investmentPage <= 1 || loading}
                  onClick={() => setInvestmentPage((page) => Math.max(page - 1, 1))}
                >
                  <ChevronLeft className="mr-1 h-4 w-4" />
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={investmentPage >= investmentPages || loading}
                  onClick={() =>
                    setInvestmentPage((page) =>
                      Math.min(page + 1, investmentPages),
                    )
                  }
                >
                  Next
                  <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
        <SheetContent side="right" className={sheetContentClass}>
          <SheetHeader className={sheetHeaderClass}>
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-md bg-white/10 p-2">
                <Settings className="h-4 w-4 text-white/90" />
              </div>
              <div className="min-w-0">
                <SheetTitle className="text-lg font-semibold leading-tight text-white">
                  Loan settings
                </SheetTitle>
                <SheetDescription className="mt-0.5 text-xs text-white/70">
                  Default receivable for new loans, and the profit account used when a collection includes a profit.
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-white px-5 py-5">
            <div className="space-y-1.5">
              <label className={labelClass}>Loan Receivable Account</label>
              <TypeaheadCustom
                options={accountChoices(findDefaultReceivable())}
                labelKey={(account) =>
                  `${account.head || account.code || ""} ${account.description || account.account_name || ""}`.trim()
                }
                onChange={(items) => setSettingsAccount(items[0] || null)}
                placeholder="Select receivable account…"
                selected={settingsAccount ? [settingsAccount] : []}
              />
              <p className={hintClass}>
                New loans debit this account unless you pick a different one on that loan.
              </p>
            </div>
            <div className="space-y-1.5">
              <label className={labelClass}>Loan Profit Account</label>
              <TypeaheadCustom
                options={chartAccounts}
                labelKey={(account) =>
                  `${account.head || account.code || ""} ${account.description || account.account_name || ""}`.trim()
                }
                onChange={(items) => setSettingsProfitAccount(items[0] || null)}
                placeholder="Select profit account…"
                selected={settingsProfitAccount ? [settingsProfitAccount] : []}
              />
              <p className={hintClass}>
                Used only when a collection includes a profit. The profit is credited here.
              </p>
            </div>
            <button
              type="button"
              disabled={savingSettings}
              onClick={saveReceivableSetting}
              className="h-9 rounded-md bg-[var(--aa-navy)] px-3 text-sm font-semibold text-white disabled:opacity-60"
            >
              {savingSettings ? "Saving…" : "Save default"}
            </button>
          </div>
        </SheetContent>
      </Sheet>

      <Sheet
        open={showNewInvestment}
        onOpenChange={(open) => {
          if (!open) closeNewInvestment();
        }}
      >
        <SheetContent side="right" className={sheetContentClass}>
          <SheetHeader className={sheetHeaderClass}>
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-md bg-white/10 p-2">
                <Banknote className="h-4 w-4 text-white/90" />
              </div>
              <div className="min-w-0">
                <SheetTitle className="text-lg font-semibold leading-tight text-white">
                  New Investment
                </SheetTitle>
                <SheetDescription className="mt-0.5 text-xs text-white/70">
                  Register a beneficiary and post their opening investment in one step.
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          <div className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-white px-5 py-5">
              <div className="space-y-1.5">
                <label className={labelClass}>Beneficiary</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { value: "new", label: "New person" },
                    { value: "existing", label: "Existing" },
                  ].map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => {
                        setNewInvestmentMode(option.value);
                        if (option.value === "new") setNewInvestmentPerson(null);
                      }}
                      className={`rounded-md border py-1.5 text-[11px] font-semibold ${
                        newInvestmentMode === option.value
                          ? "border-[var(--aa-navy)] bg-[var(--aa-navy)] text-white"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              {newInvestmentMode === "new" ? (
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label className={labelClass}>
                        First name <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="text"
                        value={associateForm.firstName}
                        onChange={(e) =>
                          setAssociateForm((prev) => ({
                            ...prev,
                            firstName: e.target.value,
                          }))
                        }
                        placeholder="First name"
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className={labelClass}>
                        Last name <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="text"
                        value={associateForm.lastName}
                        onChange={(e) =>
                          setAssociateForm((prev) => ({
                            ...prev,
                            lastName: e.target.value,
                          }))
                        }
                        placeholder="Last name"
                        className={inputClass}
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className={labelClass}>
                      Phone number <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      value={associateForm.contactInfo}
                      onChange={(e) =>
                        setAssociateForm((prev) => ({
                          ...prev,
                          contactInfo: e.target.value,
                        }))
                      }
                      placeholder="Phone number"
                      className={inputClass}
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className={labelClass}>
                    Select associate <span className="text-red-600">*</span>
                  </label>
                  <TypeaheadCustom
                    options={associatesWithoutInvestment}
                    labelKey={(person) =>
                      `${person.firstName} ${person.lastName}${
                        person.employeeId ? ` (${person.employeeId})` : ""
                      }`
                    }
                    onChange={(items) => setNewInvestmentPerson(items[0] || null)}
                    placeholder="Search registered associates…"
                    selected={newInvestmentPerson ? [newInvestmentPerson] : []}
                    inputProps={{ required: true }}
                  />
                  {associatesWithoutInvestment.length === 0 ? (
                    <p className={hintClass}>
                      Everyone already has an investment. Add a new person instead.
                    </p>
                  ) : (
                    <p className={hintClass}>
                      Only associates without an opening balance are listed.
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <label className={labelClass}>
                  Principal amount <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={formatNumberWithCommas(investmentAmount)}
                  onChange={(e) =>
                    setInvestmentAmount(parseFormattedNumber(e.target.value))
                  }
                  placeholder="0.00"
                  className={`${inputClass} tabular-nums`}
                />
              </div>

              <div className="space-y-1.5">
                <label className={labelClass}>
                  Date <span className="text-red-600">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={investmentDate}
                  onChange={(e) => setInvestmentDate(e.target.value)}
                  className={inputClass}
                />
              </div>

              {renderInvestmentPayment()}

              <div className="space-y-1.5">
                <label className={labelClass}>
                  Investment account <span className="text-red-600">*</span>
                </label>
                <TypeaheadCustom
                  options={chartAccounts}
                  labelKey={(account) =>
                    `${account.head || account.code || ""} ${account.description || account.account_name || ""}`.trim()
                  }
                  onChange={(items) => setInvestmentAccount(items[0] || null)}
                  placeholder="Select investment account"
                  selected={investmentAccount ? [investmentAccount] : []}
                  inputProps={{ required: true }}
                />
              </div>

              <Collapsible
                open={entryOpen}
                onOpenChange={setEntryOpen}
                className="overflow-hidden rounded-md border border-slate-200"
              >
                <CollapsibleTrigger asChild>
                  <button
                    type="button"
                    className={`flex w-full items-center justify-between gap-2 bg-slate-50 px-3 py-2 text-left hover:bg-slate-100 ${
                      entryOpen ? "border-b border-slate-200" : ""
                    }`}
                    aria-expanded={entryOpen}
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Entry
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${
                        entryOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <table className="min-w-full">
                    <thead>
                      <tr className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <th className="px-3 py-2 text-left">Account</th>
                        <th className="px-3 py-2 text-right">Debit</th>
                        <th className="px-3 py-2 text-right">Credit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      <tr>
                        <td className="px-3 py-2 text-slate-900">
                          {investmentAccount
                            ? `${investmentAccount.head || investmentAccount.code || ""} — ${investmentAccount.description || investmentAccount.account_name || investmentAccount.name || "Investment"}`.replace(/^\s—\s/, "")
                            : "Select an investment account"}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-900">
                          {formatCurrency(parseFloat(parseFormattedNumber(investmentAmount)) || 0)}
                        </td>
                        <td className="px-3 py-2 text-right text-slate-400">—</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 text-slate-900">
                          {investmentCreditLabel()}
                        </td>
                        <td className="px-3 py-2 text-right text-slate-400">—</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-900">
                          {formatCurrency(parseFloat(parseFormattedNumber(investmentAmount)) || 0)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </CollapsibleContent>
              </Collapsible>
            </div>

            <div className={sheetFooterClass}>
              <Button
                type="button"
                variant="outline"
                onClick={closeNewInvestment}
                disabled={savingAssociate || savingInvestment}
                className="rounded-md"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={savingAssociate || savingInvestment}
                onClick={createNewInvestment}
                className="rounded-md bg-[var(--aa-navy)] text-white hover:bg-[var(--aa-navy-hover)]"
              >
                {savingAssociate || savingInvestment
                  ? "Saving…"
                  : "Create investment"}
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      <Sheet open={associatePanelOpen} onOpenChange={setAssociatePanelOpen}>
        <SheetContent side="right" className={sheetContentClass}>
          <SheetHeader className={sheetHeaderClass}>
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-md bg-white/10 p-2">
                <User className="h-4 w-4 text-white/90" />
              </div>
              <div className="min-w-0">
                <SheetTitle className="text-lg font-semibold leading-tight text-white">
                  Investments
                </SheetTitle>
                <SheetDescription className="mt-0.5 text-xs text-white/70">
                  Register someone who is not on payroll. Edit their opening balance, or record a payment they bring back.
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto bg-white px-5 py-5">
            {!investmentPerson ? (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Register
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={associateForm.firstName}
                  onChange={(e) =>
                    setAssociateForm((prev) => ({
                      ...prev,
                      firstName: e.target.value,
                    }))
                  }
                  placeholder="First name"
                  className={inputClass}
                />
                <input
                  type="text"
                  value={associateForm.lastName}
                  onChange={(e) =>
                    setAssociateForm((prev) => ({
                      ...prev,
                      lastName: e.target.value,
                    }))
                  }
                  placeholder="Last name"
                  className={inputClass}
                />
              </div>
              <input
                type="text"
                value={associateForm.contactInfo}
                onChange={(e) =>
                  setAssociateForm((prev) => ({
                    ...prev,
                    contactInfo: e.target.value,
                  }))
                }
                placeholder="Phone number"
                className={inputClass}
              />
              <button
                type="button"
                disabled={savingAssociate}
                onClick={saveBusinessAssociate}
                className="h-9 rounded-md bg-[var(--aa-navy)] px-3 text-sm font-semibold text-white disabled:opacity-60"
              >
                {savingAssociate ? "Saving…" : "Register"}
              </button>
            </div>
            ) : null}

            {investmentPerson ? (
              <div className="space-y-5">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {investmentPerson.firstName} {investmentPerson.lastName}
                  </p>
                  <p className="text-xs text-slate-500">
                    {investmentPerson.employeeId ? `#${investmentPerson.employeeId}` : ""}
                    {investmentPerson.employeeId ? " · " : ""}
                    Current balance{" "}
                    <span className="font-semibold tabular-nums text-slate-900">
                      {formatCurrency(
                        investmentCurrentBalance(
                          employees.find((row) => row.id === investmentPerson.id) ||
                            investmentPerson,
                        ),
                      )}
                    </span>
                  </p>
                </div>

                <div className="space-y-3 rounded-lg border border-slate-200 p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {Number(investmentPerson.investmentOpeningBalance) > 0
                    ? "Edit opening balance"
                    : "Investment opening balance"}
                </p>
                <div className="space-y-1.5">
                  <label className={labelClass}>
                    Principal amount <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    value={formatNumberWithCommas(investmentAmount)}
                    onChange={(e) =>
                      setInvestmentAmount(parseFormattedNumber(e.target.value))
                    }
                    placeholder="0.00"
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className={labelClass}>
                    Date <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={investmentDate}
                    onChange={(e) => setInvestmentDate(e.target.value)}
                    className={inputClass}
                  />
                </div>
                {renderInvestmentPayment()}
                <div className="space-y-1.5">
                  <label className={labelClass}>
                    Investment account <span className="text-red-600">*</span>
                  </label>
                  <TypeaheadCustom
                    options={chartAccounts}
                    labelKey={(account) =>
                      `${account.head || account.code || ""} ${account.description || account.account_name || ""}`.trim()
                    }
                    onChange={(items) => setInvestmentAccount(items[0] || null)}
                    placeholder="Select investment account"
                    selected={investmentAccount ? [investmentAccount] : []}
                    inputProps={{ required: true }}
                  />
                </div>
                <Collapsible
                  open={entryOpen}
                  onOpenChange={setEntryOpen}
                  className="overflow-hidden rounded-md border border-slate-200"
                >
                  <CollapsibleTrigger asChild>
                    <button
                      type="button"
                      className={`flex w-full items-center justify-between gap-2 bg-slate-50 px-3 py-2 text-left hover:bg-slate-100 ${
                        entryOpen ? "border-b border-slate-200" : ""
                      }`}
                      aria-expanded={entryOpen}
                    >
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Entry
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${
                          entryOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                  <table className="min-w-full">
                    <thead>
                      <tr className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <th className="px-3 py-2 text-left">Account</th>
                        <th className="px-3 py-2 text-right">Debit</th>
                        <th className="px-3 py-2 text-right">Credit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      <tr>
                        <td className="px-3 py-2 text-slate-900">
                          {investmentAccount
                            ? `${investmentAccount.head || investmentAccount.code || ""} — ${investmentAccount.description || investmentAccount.account_name || investmentAccount.name || "Investment"}`.replace(/^\s—\s/, "")
                            : "Select an investment account"}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-900">
                          {formatCurrency(parseFloat(parseFormattedNumber(investmentAmount)) || 0)}
                        </td>
                        <td className="px-3 py-2 text-right text-slate-400">—</td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 text-slate-900">
                          {investmentCreditLabel()}
                        </td>
                        <td className="px-3 py-2 text-right text-slate-400">—</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-900">
                          {formatCurrency(parseFloat(parseFormattedNumber(investmentAmount)) || 0)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  </CollapsibleContent>
                </Collapsible>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={savingInvestment}
                    onClick={saveInvestmentBalance}
                    className="h-9 rounded-md bg-[var(--aa-navy)] px-3 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    {savingInvestment
                      ? "Saving…"
                      : Number(investmentPerson.investmentOpeningBalance) > 0
                        ? "Update opening balance"
                        : "Post opening balance"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setInvestmentPerson(null)}
                    className="h-9 rounded-md border border-slate-200 px-3 text-sm font-semibold text-slate-600"
                  >
                    Cancel
                  </button>
                </div>
                </div>

                {(() => {
                  const outstanding = investmentCurrentBalance(
                    employees.find((row) => row.id === investmentPerson.id) ||
                      investmentPerson,
                  );
                  const receiptAccounts =
                    receiptMode === "cash"
                      ? cashAccounts.map((account) => ({
                          code: String(account.head || account.code || ""),
                          label: `${account.head || account.code || ""} ${account.description || account.account_name || ""}`.trim(),
                        }))
                      : receiptMode === "bank"
                        ? bankAccounts.map((account) => ({
                            code: String(
                              account.account_code || account.head || account.code || "",
                            ),
                            label: `${account.account_code || account.head || account.code || ""} ${account.account_name || account.name || "Bank account"}`.trim(),
                          }))
                        : [];
                  return (
                    <div
                      id="investment-receive"
                      className="space-y-3 rounded-lg border border-slate-200 p-3"
                    >
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Receive payment
                      </p>
                      <p className={hintClass}>
                        Money they bring back. Current balance {formatCurrency(outstanding)}.
                      </p>
                      <div className="space-y-1.5">
                        <label className={labelClass}>
                          Amount <span className="text-red-600">*</span>
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          required
                          value={formatNumberWithCommas(receiptAmount)}
                          onChange={(e) =>
                            setReceiptAmount(parseFormattedNumber(e.target.value))
                          }
                          placeholder="0.00"
                          className={`${inputClass} tabular-nums`}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className={labelClass}>Profit</label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={formatNumberWithCommas(receiptProfit)}
                          onChange={(e) =>
                            setReceiptProfit(parseFormattedNumber(e.target.value))
                          }
                          placeholder="0.00"
                          className={`${inputClass} tabular-nums`}
                        />
                        <p className={hintClass}>
                          Extra they pay on top of the investment. Cash received is amount plus profit.
                        </p>
                      </div>
                      {(parseFloat(parseFormattedNumber(receiptProfit)) || 0) > 0 ? (
                        <div className="space-y-1.5">
                          <label className={labelClass}>
                            Profit account <span className="text-red-600">*</span>
                          </label>
                          <TypeaheadCustom
                            options={accountChoices(findDefaultProfit())}
                            labelKey={(account) =>
                              `${account.head || account.code || ""} ${account.description || account.account_name || ""}`.trim()
                            }
                            onChange={(items) =>
                              setReceiptProfitAccount(items[0] || null)
                            }
                            placeholder="Select profit account…"
                            selected={
                              receiptProfitAccount ? [receiptProfitAccount] : []
                            }
                          />
                          <p className={hintClass}>
                            Profit is credited to this head.
                          </p>
                        </div>
                      ) : null}
                      <div className="space-y-1.5">
                        <label className={labelClass}>
                          Date <span className="text-red-600">*</span>
                        </label>
                        <input
                          type="date"
                          required
                          value={receiptDate}
                          onChange={(e) => setReceiptDate(e.target.value)}
                          className={inputClass}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className={labelClass}>
                          Paid into <span className="text-red-600">*</span>
                        </label>
                        <select
                          required
                          value={receiptMode}
                          onChange={(e) => {
                            setReceiptMode(e.target.value);
                            setReceiptAccount("");
                          }}
                          className={inputClass}
                        >
                          <option value="">Select</option>
                          <option value="cash">Cash</option>
                          <option value="bank">Bank</option>
                        </select>
                      </div>
                      {receiptMode ? (
                        <div className="space-y-1.5">
                          <label className={labelClass}>
                            {receiptMode === "cash" ? "Cash account" : "Bank account"}{" "}
                            <span className="text-red-600">*</span>
                          </label>
                          <select
                            required
                            value={receiptAccount}
                            onChange={(e) => setReceiptAccount(e.target.value)}
                            className={inputClass}
                          >
                            <option value="">
                              {receiptMode === "cash"
                                ? "Select cash account"
                                : "Select bank account"}
                            </option>
                            {receiptAccounts
                              .filter((account) => account.code)
                              .map((account) => (
                                <option key={account.code} value={account.code}>
                                  {account.label}
                                </option>
                              ))}
                          </select>
                        </div>
                      ) : null}
                      {receiptAccount ? (
                        <div className="overflow-hidden rounded-md border border-slate-200 text-sm">
                          {(() => {
                            const principal =
                              parseFloat(parseFormattedNumber(receiptAmount)) ||
                              0;
                            const profitAmt =
                              parseFloat(parseFormattedNumber(receiptProfit)) ||
                              0;
                            const cashIn = principal + profitAmt;
                            const profitLabel = receiptProfitAccount
                              ? `${receiptProfitAccount.head || receiptProfitAccount.code || ""} — ${receiptProfitAccount.description || receiptProfitAccount.account_name || "Profit"}`.replace(/^\s—\s/, "")
                              : "Select a profit account";
                            return (
                              <>
                          <div className="flex items-start justify-between gap-3 px-3 py-2">
                            <span className="text-slate-900">
                              {receiptAccounts.find((account) => account.code === receiptAccount)?.label ||
                                "Cash or bank"}
                            </span>
                            <span className="shrink-0 font-semibold tabular-nums text-slate-900">
                              Dr {formatCurrency(cashIn)}
                            </span>
                          </div>
                          <div className="flex items-start justify-between gap-3 border-t border-slate-100 px-3 py-2">
                            <span className="text-slate-900">
                              {(() => {
                                const head = investmentPerson.investmentAccountHead;
                                const saved = chartAccounts.find(
                                  (account) =>
                                    String(account.head || account.code) === String(head),
                                );
                                if (!saved) return head || "Investment account";
                                return `${saved.head || saved.code || head} — ${saved.description || saved.account_name || "Investment"}`;
                              })()}
                            </span>
                            <span className="shrink-0 font-semibold tabular-nums text-slate-900">
                              Cr {formatCurrency(principal)}
                            </span>
                          </div>
                          {profitAmt > 0 ? (
                            <div className="flex items-start justify-between gap-3 border-t border-slate-100 px-3 py-2">
                              <span className="text-slate-900">{profitLabel}</span>
                              <span className="shrink-0 font-semibold tabular-nums text-slate-900">
                                Cr {formatCurrency(profitAmt)}
                              </span>
                            </div>
                          ) : null}
                              </>
                            );
                          })()}
                        </div>
                      ) : null}
                      <button
                        type="button"
                        disabled={savingReceipt || outstanding <= 0}
                        onClick={receiveInvestmentPayment}
                        className="h-9 rounded-md bg-[var(--aa-navy)] px-3 text-sm font-semibold text-white disabled:opacity-60"
                      >
                        {savingReceipt ? "Saving…" : "Receive payment"}
                      </button>
                    </div>
                  );
                })()}
              </div>
            ) : null}

            {!investmentPerson ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Registered ({businessAssociates.length})
              </p>
              {businessAssociates.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-500">
                  No investments yet.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {businessAssociates.map((person) => (
                    <li
                      key={person.id}
                      className="flex items-center justify-between gap-3 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {person.firstName} {person.lastName}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          #{person.employeeId}
                          {person.contactInfo ? ` · ${person.contactInfo}` : ""}
                        </p>
                        <p className="text-xs font-semibold tabular-nums text-slate-700">
                          Principal {formatCurrency(investmentPrincipal(person))}
                        </p>
                        <p className="text-xs font-semibold tabular-nums text-slate-700">
                          Current balance {formatCurrency(investmentCurrentBalance(person))}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => openInvestmentBalance(person)}
                          className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[var(--aa-navy)] hover:bg-slate-50"
                        >
                          {Number(person.investmentOpeningBalance) > 0
                            ? "Edit opening balance"
                            : "Opening balance"}
                        </button>
                        <button
                          type="button"
                          onClick={() => openInvestmentReceipt(person)}
                          className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[var(--aa-navy)] hover:bg-slate-50"
                        >
                          Receive payment
                        </button>
                        <button
                          type="button"
                          onClick={() => openLoanForAssociate(person)}
                          className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[var(--aa-navy)] hover:bg-slate-50"
                        >
                          Give loan
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>

      {/* New Loan Sheet */}
      <Sheet
        open={showForm}
        onOpenChange={(open) => {
          if (!open) handleCloseForm();
        }}
      >
        <SheetContent side="right" className={sheetContentClass}>
          <SheetHeader className={sheetHeaderClass}>
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-md bg-white/10 p-2">
                <Banknote className="h-4 w-4 text-white/90" />
              </div>
              <div className="min-w-0">
                <SheetTitle className="text-lg font-semibold leading-tight text-white">
                  {editMode ? "Edit Loan Request" : "New Loan Disbursement"}
                </SheetTitle>
                <SheetDescription className="mt-0.5 text-xs text-white/70">
                  {editMode
                    ? "Update pending loan details"
                    : "Record loan and post accounting entries to the ledger"}
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

          <form
            onSubmit={handleSaveLoan}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-white px-5 py-5">
              <div className="space-y-1.5">
                <label className={labelClass}>Reference Number</label>
                <input
                  type="text"
                  readOnly
                  value={
                    editMode
                      ? "Existing request"
                      : loanReferenceLoading
                        ? "Generating…"
                        : loanReferencePreview || "Auto on submit"
                  }
                  className={`${inputClass} bg-slate-50 font-mono text-slate-700`}
                />
                <p className={hintClass}>
                  From the LN number generator — same reference posted to the
                  general ledger
                </p>
              </div>

              <div className="space-y-1.5">
                <label className={labelClass}>Employee</label>
                <TypeaheadCustom
                  options={pickerOptions}
                  labelKey={(i) =>
                    `${i.firstName} ${i.lastName} (${i.employeeId})`
                  }
                  onChange={(items) => selectLoanPerson(items[0] || null)}
                  placeholder="Search employees..."
                  selected={selectedEmployee ? [selectedEmployee] : []}
                />
              </div>

              <div className="space-y-1.5">
                <label className={labelClass}>Loan Receivable Account</label>
                <TypeaheadCustom
                  options={accountChoices(findDefaultReceivable())}
                  labelKey={(i) =>
                    `${i.head || i.code || ""} ${i.description || i.account_name || ""}`.trim()
                  }
                  onChange={(items) => setSelectedReceivable(items[0] || null)}
                  placeholder="Select receivable account…"
                  selected={selectedReceivable ? [selectedReceivable] : []}
                  clearButton
                />
                <p className={hintClass}>
                  Default head is 112104 Staff Advances and Imprests. Change it
                  here only for this loan.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className={labelClass}>Principal Amount</label>
                  <input
                    type="text"
                    name="amount"
                    required
                    value={formatNumberWithCommas(formData.amount)}
                    onChange={(e) => {
                      const val = parseFormattedNumber(e.target.value);
                      setFormData((p) => ({ ...p, amount: val }));
                    }}
                    placeholder="0.00"
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className={labelClass}>Profit (optional)</label>
                  <input
                    type="text"
                    name="profit"
                    value={formatNumberWithCommas(formData.profit)}
                    onChange={(e) => {
                      const val = parseFormattedNumber(e.target.value);
                      setFormData((p) => ({ ...p, profit: val }));
                    }}
                    placeholder="0.00"
                    className={`${inputClass} tabular-nums`}
                  />
                  <p className={hintClass}>
                    Added to what they owe, and credited to the profit account in Settings.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <label className={labelClass}>Duration (Months)</label>
                  <input
                    type="number"
                    name="durationMonths"
                    required
                    min="1"
                    value={formData.durationMonths}
                    onChange={handleInputChange}
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className={labelClass}>Repayment Method</label>
                  <p className={hintClass}>
                    {isBusinessAssociate(selectedEmployee)
                      ? "They repay the loan themselves"
                      : "How the staff will repay"}
                  </p>
                  <select
                    className={inputClass}
                    value={
                      isBusinessAssociate(selectedEmployee)
                        ? "Self"
                        : formData.repaymentMethod || "Salary Deduction"
                    }
                    disabled={isBusinessAssociate(selectedEmployee)}
                    onChange={(e) =>
                      setFormData((p) => ({
                        ...p,
                        repaymentMethod: e.target.value,
                      }))
                    }
                  >
                    {!isBusinessAssociate(selectedEmployee) && (
                      <option value="Salary Deduction">Salary Deduction</option>
                    )}
                    <option value="Self">Self (Manual Payment)</option>
                  </select>
                </div>
                {formData.repaymentMethod !== "Self" && (
                  <div className="space-y-1.5">
                    <label className={labelClass}>Applies From</label>
                    <p className={hintClass}>First salary month to deduct</p>
                    <input
                      type="month"
                      name="startMonth"
                      required
                      value={formData.startMonth || ""}
                      onChange={handleInputChange}
                      className={inputClass}
                    />
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-[var(--aa-navy)]/15 bg-[var(--aa-sidebar-active)] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--aa-navy)]">
                  Monthly Breakdown
                </p>
                <p className="mt-1 text-base font-semibold tabular-nums text-[var(--aa-navy)]">
                  {formatCurrency(
                    (parseFloat(formData.amount || 0) +
                      parseFloat(formData.profit || 0)) /
                      parseInt(formData.durationMonths || 1, 10),
                  )}
                  <span className="text-sm font-medium text-slate-500"> /Mo</span>
                </p>
              </div>

              <div className="space-y-1.5">
                <label className={labelClass}>Purpose / Note</label>
                <textarea
                  name="purpose"
                  rows={2}
                  value={formData.purpose}
                  onChange={handleInputChange}
                  placeholder="Optional note about this loan..."
                  className="min-h-[72px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none resize-none focus:border-[var(--aa-accent)] focus:ring-1 focus:ring-[var(--aa-accent)]"
                />
              </div>

              <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/80 p-3">
                <div>
                  <label className={labelClass}>Mode of Payment</label>
                  <p className={hintClass}>How we disburse the loan (pay staff)</p>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {["bank", "cheque", "cash", "others"].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => selectPaymentMode(m)}
                      className={`rounded-md border py-2 text-[10px] font-semibold uppercase tracking-wide transition-all ${
                        paymentMode === m
                          ? "border-[var(--aa-navy)] bg-[var(--aa-navy)] text-white"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <label className={labelClass}>
                    {paymentMode === "cash"
                      ? "Pay From (Cash Account)"
                      : paymentMode === "others"
                        ? "Pay From (Chart of Accounts)"
                        : "Pay From (Bank Account)"}
                  </label>
                  {["bank", "cheque"].includes(paymentMode) ? (
                    <Select
                      value={
                        selectedBank?.id?.toString() ||
                        selectedBank?.account_code?.toString() ||
                        selectedBank?.head?.toString() ||
                        ""
                      }
                      onValueChange={(value) => {
                        const account = bankAccounts.find(
                          (acc) =>
                            acc.id?.toString() === value ||
                            acc.account_code === value ||
                            acc.head === value,
                        );
                        setSelectedBank(account || null);
                      }}
                    >
                      <SelectTrigger className="h-10 w-full rounded-md border-slate-300 bg-white text-sm">
                        <SelectValue placeholder="Select bank account..." />
                      </SelectTrigger>
                      <SelectContent className="z-[300]">
                        {bankAccounts.map((account) => (
                          <SelectItem
                            key={account.id || account.account_code || account.head}
                            value={(
                              account.id ||
                              account.account_code ||
                              account.head
                            ).toString()}
                          >
                            {account.account_code || account.head}{" "}
                            {account.account_name || account.name || "Bank Account"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : paymentMode === "others" ? (
                    <TypeaheadCustom
                      options={chartAccounts}
                      labelKey={(account) =>
                        `${account.head || account.code || ""} ${account.description || account.account_name || ""}`.trim()
                      }
                      onChange={(items) => setSelectedOther(items[0] || null)}
                      placeholder="Search account head..."
                      selected={selectedOther ? [selectedOther] : []}
                    />
                  ) : (
                    <TypeaheadCustom
                      options={cashAccounts}
                      labelKey={(i) =>
                        `${i.head || i.code} - ${i.description || i.name || "Cash"}`
                      }
                      onChange={(items) => setSelectedCash(items[0] || null)}
                      placeholder="Select cash account..."
                      selected={selectedCash ? [selectedCash] : []}
                    />
                  )}
                </div>

                {paymentMode === "cheque" && (
                  <div className="space-y-1.5">
                    <label className={labelClass}>
                      Cheque Number <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={chequeNumber}
                      onChange={(e) => setChequeNumber(e.target.value)}
                      placeholder="e.g. 00452189"
                      className={inputClass}
                    />
                    <p className={hintClass}>
                      Required for cheque disbursements — included in the ledger
                      description
                    </p>
                  </div>
                )}
              </div>

              <div className="overflow-hidden rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAccountingTreatment((v) => !v)}
                  className="flex w-full items-center justify-between gap-3 bg-slate-50 p-3 text-left hover:bg-slate-100/80"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <CreditCard className="h-4 w-4 shrink-0 text-[var(--aa-navy)]" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800">
                        Accounting Treatment
                      </p>
                      <p className={hintClass}>
                        {editMode
                          ? "Ledger posts when the loan is approved/disbursed"
                          : "Will post to general ledger on submit"}
                      </p>
                    </div>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${
                      showAccountingTreatment ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {showAccountingTreatment && (
                  <div className="space-y-3 border-t border-slate-200 bg-white p-3">
                    <div className="overflow-hidden rounded-md border border-slate-200 text-sm">
                      <div className="grid grid-cols-[1fr_auto_auto] gap-2 bg-slate-50 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        <span>Account</span>
                        <span className="w-24 text-right">Debit</span>
                        <span className="w-24 text-right">Credit</span>
                      </div>
                      <div className="grid grid-cols-[1fr_auto_auto] items-center gap-2 border-b border-slate-100 px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-800">
                            Dr · Loan Receivable
                          </p>
                          <p className="truncate font-mono text-[10px] text-slate-500">
                            {selectedReceivable?.head ||
                              selectedReceivable?.code ||
                              "Select receivable account…"}
                          </p>
                        </div>
                        <span className="w-24 text-right text-xs font-semibold tabular-nums text-slate-900">
                          {parseFloat(formData.amount) > 0 || parseFloat(formData.profit) > 0
                            ? formatCurrency(
                                (parseFloat(formData.amount) || 0) +
                                  (parseFloat(formData.profit) || 0),
                              )
                            : "—"}
                        </span>
                        <span className="w-24 text-right text-xs text-slate-300">—</span>
                      </div>
                      <div className="grid grid-cols-[1fr_auto_auto] items-center gap-2 border-b border-slate-100 px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-800">
                            Cr ·{" "}
                            {paymentMode === "cash"
                              ? "Cash"
                              : paymentMode === "others"
                                ? "Account Head"
                                : "Bank"}
                          </p>
                          <p className="truncate font-mono text-[10px] text-slate-500">
                            {paymentMode === "cash"
                              ? selectedCash?.head ||
                                selectedCash?.code ||
                                "Select cash account…"
                              : paymentMode === "others"
                                ? selectedOther?.head ||
                                  selectedOther?.code ||
                                  selectedOther?.account_code ||
                                  "Select account head…"
                                : selectedBank?.account_code ||
                                  selectedBank?.head ||
                                  "Select bank account…"}
                          </p>
                        </div>
                        <span className="w-24 text-right text-xs text-slate-300">—</span>
                        <span className="w-24 text-right text-xs font-semibold tabular-nums text-slate-900">
                          {formData.amount
                            ? formatCurrency(parseFloat(formData.amount))
                            : "—"}
                        </span>
                      </div>
                      {parseFloat(formData.profit) > 0 && (
                        <div className="grid grid-cols-[1fr_auto_auto] items-center gap-2 px-3 py-2.5">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-slate-800">
                              Cr · Loan Profit
                            </p>
                            <p className="truncate font-mono text-[10px] text-slate-500">
                              {accountHead(findDefaultProfit()) ||
                                "Set profit account in Settings"}
                            </p>
                          </div>
                          <span className="w-24 text-right text-xs text-slate-300">—</span>
                          <span className="w-24 text-right text-xs font-semibold tabular-nums text-slate-900">
                            {formatCurrency(parseFloat(formData.profit))}
                          </span>
                        </div>
                      )}
                    </div>

                    {!(
                      selectedReceivable?.head || selectedReceivable?.code
                    ) && (
                      <p className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
                        Select a loan receivable account above before saving.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className={sheetFooterClass}>
              <Button
                type="button"
                variant="outline"
                onClick={handleCloseForm}
                disabled={submitting}
                className="rounded-md"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-[var(--aa-navy)] text-white hover:bg-[var(--aa-navy-hover)]"
              >
                {submitting
                  ? "Processing..."
                  : editMode
                    ? "Update Request"
                    : "Disburse & Post to Ledger"}
              </Button>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {/* Approval & Disbursement Modal */}
      {showApproveModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-[200]">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden flex flex-col border border-gray-200 animate-in zoom-in-95 duration-200">
            <div className="p-6 bg-emerald-600 text-white text-center">
              <CheckCircle size={48} className="mx-auto mb-2 text-emerald-100" />
              <h3 className="text-xl font-bold italic uppercase tracking-tighter">Authorize Funds</h3>
              <p className="text-emerald-50 text-[10px] font-bold uppercase tracking-widest">TREASURY DISBURSEMENT</p>
            </div>

            <form onSubmit={handleApproveLoan} className="p-6 space-y-6">
              <div className="bg-gray-50 rounded-xl p-4 text-center border border-gray-100">
                <p className="text-xs font-bold text-gray-500 uppercase">Total to Disburse</p>
                <p className="text-2xl font-black text-gray-900">{formatCurrency(showApproveModal.amount)}</p>
              </div>

              <div className="space-y-4">
                <div className="space-y-1">
                  <Label className="text-xs font-bold text-gray-700">Mode of Payment</Label>
                  <div className="grid grid-cols-4 gap-2">
                    {['bank', 'cheque', 'cash', 'others'].map(m => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => selectPaymentMode(m)}
                        className={`py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest border transition-all ${paymentMode === m ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-gray-50 text-gray-400 border-gray-200 hover:bg-gray-100'}`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                {(paymentMode === "bank" || paymentMode === "cheque" || paymentMode === "cash" || paymentMode === "others") && (
                  <div className="space-y-4">
                    <div className="space-y-1">
                      {["bank", "cheque"].includes(paymentMode) ? (
                        <>
                          <Label className="text-xs font-bold text-gray-700 block mb-1">
                            Pay From (Bank Account)
                          </Label>
                          <Select
                            value={selectedBank?.id?.toString() || selectedBank?.account_code?.toString() || selectedBank?.head?.toString() || ""}
                            onValueChange={(value) => {
                              const account = bankAccounts.find(
                                (acc) => acc.id?.toString() === value || acc.account_code === value || acc.head === value
                              );
                              setSelectedBank(account || null);
                            }}
                          >
                            <SelectTrigger className="w-full h-10 bg-white border border-gray-200 text-gray-900 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none">
                              <SelectValue placeholder="Select account..." />
                            </SelectTrigger>
                            <SelectContent className="z-[300]">
                              {bankAccounts.map((account) => (
                                <SelectItem
                                  key={account.id || account.account_code || account.head}
                                  value={(account.id || account.account_code || account.head).toString()}
                                >
                                  {account.account_code || account.head}  {account.account_name || account.name || 'Bank Account'}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </>
                      ) : paymentMode === "others" ? (
                        <>
                          <Label className="text-xs font-bold text-gray-700 block mb-1">
                            Pay From (Chart of Accounts)
                          </Label>
                          <TypeaheadCustom
                            options={chartAccounts}
                            labelKey={(account) =>
                              `${account.head || account.code || ""} ${account.description || account.account_name || ""}`.trim()
                            }
                            onChange={(items) => setSelectedOther(items[0] || null)}
                            placeholder="Search account head..."
                            selected={selectedOther ? [selectedOther] : []}
                          />
                        </>
                      ) : (
                        <>
                          <Label className="text-xs font-bold text-gray-700 block mb-1">
                            Pay From (Cash Account)
                          </Label>
                          <TypeaheadCustom
                            options={cashAccounts}
                            labelKey={(i) => `${i.head || i.code} - ${i.description || i.name || "Cash"}`}
                            onChange={(items) => setSelectedCash(items[0] || null)}
                            placeholder="Select cash account..."
                            selected={selectedCash ? [selectedCash] : []}
                          />
                        </>
                      )}
                    </div>

                    {paymentMode === "cheque" && (
                      <div className="space-y-1">
                        <Label className="text-xs font-bold text-gray-700 block mb-1">Cheque Number</Label>
                        <input
                          type="text"
                          value={chequeNumber}
                          onChange={(e) => setChequeNumber(e.target.value)}
                          placeholder="Enter cheque number..."
                          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-1">
                  <Label className="text-xs font-bold text-gray-700">Ref / Tracking No.</Label>
                  <input
                    type="text"
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="Reference..."
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
              </div>

              <div className="pt-4 flex flex-col gap-2 text-center">
                <Button type="submit" disabled={approvalLoading} className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-12 rounded-xl text-sm">
                  {approvalLoading ? "Authorizing..." : "Commit Disbursement"}
                </Button>
                <button type="button" onClick={() => setShowApproveModal(null)} className="text-xs font-bold text-gray-400 hover:text-gray-600">Cancel Action</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Ledger Sheet */}
      <Sheet
        open={Boolean(viewLoanId)}
        onOpenChange={(open) => {
          if (!open) {
            setViewLoanId(null);
            setShowRepaymentForm(false);
          }
        }}
      >
        <SheetContent
          side="right"
          className="!inset-y-0 !right-0 !left-auto flex h-full w-full max-w-full flex-col gap-0 overflow-hidden border-l border-slate-200 p-0 data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:!max-w-xl [&>button]:text-white [&>button]:opacity-80 [&>button]:hover:bg-white/10 [&>button]:hover:opacity-100"
        >
          <SheetHeader className={sheetHeaderClass}>
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-white/15 text-sm font-semibold text-white">
                {viewLoanData?.employee?.firstName?.[0]}
                {viewLoanData?.employee?.lastName?.[0]}
              </div>
              <div className="min-w-0">
                <SheetTitle className="text-lg font-semibold leading-tight text-white">
                  Loan History & Ledger
                </SheetTitle>
                <SheetDescription className="mt-0.5 text-xs text-white/70">
                  {viewLoanData?.employee?.firstName}{" "}
                  {viewLoanData?.employee?.lastName}
                  {viewLoanData?.referenceNumber
                    ? ` · ${viewLoanData.referenceNumber}`
                    : ""}
                </SheetDescription>
              </div>
            </div>
          </SheetHeader>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto bg-white px-5 py-5">
               {!viewLoanData ? (
                 <div className="py-16 text-center">
                   <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[var(--aa-navy)] border-t-transparent"></div>
                   <p className="mt-4 text-xs font-medium uppercase tracking-wide text-slate-400">Loading…</p>
                 </div>
               ) : (
                 <>
                   <div className="grid grid-cols-3 gap-3">
                     <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                       <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Principal</p>
                       <p className="mt-1 text-sm font-semibold tabular-nums text-slate-900">{formatCurrency(viewLoanData.amount)}</p>
                       {parseFloat(viewLoanData.profit) > 0 && (
                         <p className="mt-0.5 text-[10px] font-medium text-slate-500">
                           Profit {formatCurrency(viewLoanData.profit)}
                         </p>
                       )}
                     </div>
                     <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                       <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Paid</p>
                       <p className="mt-1 text-sm font-semibold tabular-nums text-emerald-600">{formatCurrency(viewLoanData.amountPaid || 0)}</p>
                     </div>
                     <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Outstanding</p>
                        <p className="mt-1 text-sm font-semibold tabular-nums text-orange-600">{formatCurrency(loanBalance(viewLoanData))}</p>
                     </div>
                   </div>

                   <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
                     <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                       <div>
                         <p className="text-xs font-semibold text-slate-800">
                           Repayment Schedule
                         </p>
                         <p className={hintClass}>
                           Adjust method and remaining months, then save
                         </p>
                         {viewLoanData.referenceNumber ? (
                           <p className="mt-1 font-mono text-[11px] text-slate-500">
                             Ref: {viewLoanData.referenceNumber}
                           </p>
                         ) : null}
                       </div>
                       <div className="rounded-md border border-[var(--aa-navy)]/15 bg-[var(--aa-sidebar-active)] px-3 py-2 text-right">
                         <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--aa-navy)]">
                           Monthly Deduction
                         </p>
                         <p className="text-sm font-semibold tabular-nums text-[var(--aa-navy)]">
                           {formatCurrency(draftMonthlyDeduction)}/Mo
                         </p>
                       </div>
                     </div>

                     <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                       <div className="space-y-1.5">
                         <label className={labelClass}>
                           Repayment Method
                         </label>
                         <select
                           className={`${inputClass} disabled:opacity-60`}
                           value={scheduleDraft.repaymentMethod}
                           disabled={
                             savingSchedule ||
                             ["Paid Off", "Rejected"].includes(
                               viewLoanData.status,
                             )
                           }
                           onChange={(e) =>
                             setScheduleDraft((prev) => ({
                               ...prev,
                               repaymentMethod: e.target.value,
                             }))
                           }
                         >
                           <option value="Salary Deduction">
                             Salary Deduction
                           </option>
                           <option value="Self">Self (Manual Payment)</option>
                         </select>
                       </div>
                       <div className="space-y-1.5">
                         <label className={labelClass}>
                           Duration (Months)
                         </label>
                         <p className={hintClass}>
                           Remaining repayment period
                         </p>
                         <input
                           type="number"
                           min="1"
                           className={`${inputClass} disabled:opacity-60`}
                           value={scheduleDraft.durationMonths}
                           disabled={
                             savingSchedule ||
                             ["Paid Off", "Rejected"].includes(
                               viewLoanData.status,
                             )
                           }
                           onChange={(e) =>
                             setScheduleDraft((prev) => ({
                               ...prev,
                               durationMonths: e.target.value,
                             }))
                           }
                         />
                       </div>
                       {scheduleDraft.repaymentMethod !== "Self" && (
                         <div className="space-y-1.5 sm:col-span-2">
                           <label className={labelClass}>Applies From</label>
                           <p className={hintClass}>
                             First salary month deductions begin
                           </p>
                           <input
                             type="month"
                             className={`${inputClass} disabled:opacity-60 sm:max-w-xs`}
                             value={scheduleDraft.startMonth || ""}
                             disabled={
                               savingSchedule ||
                               ["Paid Off", "Rejected"].includes(
                                 viewLoanData.status,
                               )
                             }
                             onChange={(e) =>
                               setScheduleDraft((prev) => ({
                                 ...prev,
                                 startMonth: e.target.value,
                               }))
                             }
                           />
                         </div>
                       )}
                     </div>

                     <div className="flex justify-end gap-2 pt-1">
                       <Button
                         type="button"
                         variant="outline"
                         className="rounded-md"
                         disabled={
                           savingSchedule ||
                           !scheduleDirty ||
                           ["Paid Off", "Rejected"].includes(
                             viewLoanData.status,
                           )
                         }
                         onClick={() =>
                           setScheduleDraft({
                             repaymentMethod:
                               viewLoanData.repaymentMethod ||
                               "Salary Deduction",
                             durationMonths: String(
                               viewLoanData.durationMonths || 1,
                             ),
                             startMonth:
                               toYearMonth(viewLoanData.startDate) ||
                               currentYearMonth(),
                           })
                         }
                       >
                         Reset
                       </Button>
                       <Button
                         type="button"
                         className="rounded-md bg-[var(--aa-navy)] px-5 text-white hover:bg-[var(--aa-navy-hover)]"
                         disabled={
                           savingSchedule ||
                           !scheduleDirty ||
                           ["Paid Off", "Rejected"].includes(
                             viewLoanData.status,
                           )
                         }
                         onClick={handleSaveRepaymentSchedule}
                       >
                         {savingSchedule ? "Saving..." : "Save Schedule"}
                       </Button>
                     </div>
                   </div>

                   {['Approved', 'Repaying'].includes(viewLoanData.status) && (
                     <div className="flex flex-col gap-3 rounded-lg border border-[var(--aa-navy)]/15 bg-[var(--aa-sidebar-active)]/50 p-4 sm:flex-row sm:items-center sm:justify-between">
                       <div className="flex items-center gap-3">
                         <div className="rounded-md bg-[var(--aa-navy)]/10 p-2 text-[var(--aa-navy)]">
                            <HandCoins size={20} />
                         </div>
                         <div>
                            <p className="text-sm font-semibold text-slate-900">Manual Payment Recording</p>
                            <p className={hintClass}>Record a payment made directly to treasury</p>
                         </div>
                       </div>
                       <Button
                         type="button"
                         onClick={() => {
                           const next = !showRepaymentForm;
                           setShowRepaymentForm(next);
                           if (next) setShowAccountingTreatment(true);
                         }}
                         variant={showRepaymentForm ? "outline" : "default"}
                         className={
                           showRepaymentForm
                             ? "rounded-md"
                             : "rounded-md bg-[var(--aa-navy)] text-white hover:bg-[var(--aa-navy-hover)]"
                         }
                       >
                          {showRepaymentForm ? "Close Form" : "Record Payment"}
                       </Button>
                     </div>
                   )}

                    {showRepaymentForm && (
                      <div className="space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
                         <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                           <div className="space-y-1.5">
                              <label className={labelClass}>Amount to pay</label>
                              <input 
                                type="text" 
                                value={formatNumberWithCommas(repaymentAmount)} 
                                onChange={(e) => {
                                  let val = parseFormattedNumber(e.target.value);
                                  const outstanding = viewLoanData
                                    ? loanBalance(viewLoanData)
                                    : 0;
                                  const num = parseFloat(val);
                                  if (Number.isFinite(num) && num > outstanding) {
                                    val = String(outstanding);
                                    toast.error(
                                      `Max payable is ${formatCurrency(outstanding)}`,
                                    );
                                  }
                                  setRepaymentAmount(val);
                                }} 
                                className={`${inputClass} font-semibold ${
                                  repaymentAmount &&
                                  viewLoanData &&
                                  parseFloat(repaymentAmount) >
                                    loanBalance(viewLoanData)
                                    ? "border-red-400 ring-1 ring-red-300"
                                    : ""
                                }`}
                                placeholder="0.00" 
                              />
                              {viewLoanData && (
                                <p className={hintClass}>
                                  Outstanding:{" "}
                                  <span className="font-semibold text-orange-600">
                                    {formatCurrency(loanBalance(viewLoanData))}
                                  </span>
                                </p>
                              )}
                           </div>
                           <div className="space-y-1.5">
                              <label className={labelClass}>Profit (optional)</label>
                              <input
                                type="text"
                                value={formatNumberWithCommas(repaymentProfit)}
                                onChange={(e) =>
                                  setRepaymentProfit(parseFormattedNumber(e.target.value))
                                }
                                className={`${inputClass} font-semibold`}
                                placeholder="0.00"
                              />
                              <p className={hintClass}>
                                Extra collected on top of the loan. Posted to the profit account in Settings.
                              </p>
                           </div>
                           <div className="space-y-1.5">
                              <label className={labelClass}>Mode</label>
                              <div className="grid grid-cols-4 gap-1">
                                {['bank', 'cheque', 'cash', 'others'].map(m => (
                                  <button
                                    key={m}
                                    type="button"
                                    onClick={() => selectPaymentMode(m)}
                                    className={`rounded-md border py-2 text-[9px] font-semibold uppercase tracking-wide transition-all ${paymentMode === m ? 'border-[var(--aa-navy)] bg-[var(--aa-navy)] text-white' : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100'}`}
                                  >
                                    {m}
                                  </button>
                                ))}
                              </div>
                           </div>
                           {(paymentMode === "bank" || paymentMode === "cheque" || paymentMode === "cash" || paymentMode === "others") && (
                             <div className="space-y-1.5">
                               {["bank", "cheque"].includes(paymentMode) ? (
                                 <>
                                   <label className={labelClass}>
                                     Bank Account
                                   </label>
                                   <Select
                                     value={
                                       selectedBank?.id?.toString() ||
                                       selectedBank?.account_code?.toString() ||
                                       selectedBank?.head?.toString() ||
                                       ""
                                     }
                                     onValueChange={(value) => {
                                       const account = bankAccounts.find(
                                         (acc) =>
                                           acc.id?.toString() === value ||
                                           acc.account_code === value ||
                                           acc.head === value
                                       );
                                       setSelectedBank(account || null);
                                     }}
                                   >
                                     <SelectTrigger className="h-10 w-full rounded-md border-slate-300 bg-white text-sm">
                                       <SelectValue placeholder="Select account..." />
                                     </SelectTrigger>
                                     <SelectContent className="z-[300]">
                                       {bankAccounts.map((account) => (
                                         <SelectItem
                                           key={account.id || account.account_code || account.head}
                                           value={(account.id || account.account_code || account.head).toString()}
                                         >
                                           {account.account_code || account.head}{" "}
                                           {account.account_name || account.name || "Bank Account"}
                                         </SelectItem>
                                       ))}
                                     </SelectContent>
                                   </Select>
                                 </>
                               ) : paymentMode === "others" ? (
                                 <>
                                   <label className={labelClass}>
                                     Account Head
                                   </label>
                                   <TypeaheadCustom
                                     options={chartAccounts}
                                     labelKey={(account) =>
                                       `${account.head || account.code || ""} ${account.description || account.account_name || ""}`.trim()
                                     }
                                     onChange={(items) => setSelectedOther(items[0] || null)}
                                     placeholder="Search account head..."
                                     selected={selectedOther ? [selectedOther] : []}
                                   />
                                 </>
                               ) : (
                                 <>
                                   <label className={labelClass}>
                                     Cash Account
                                   </label>
                                   <TypeaheadCustom
                                     options={cashAccounts}
                                     labelKey={(i) => `${i.head || i.code} - ${i.description || i.name || "Cash"}`}
                                     onChange={(items) => setSelectedCash(items[0] || null)}
                                     placeholder="Select cash account..."
                                     selected={selectedCash ? [selectedCash] : []}
                                   />
                                 </>
                               )}
                             </div>
                           )}

                           {paymentMode === "cheque" && (
                             <div className="space-y-1.5">
                               <label className={labelClass}>Cheque No.</label>
                               <input
                                 type="text"
                                 value={chequeNumber}
                                 onChange={(e) => setChequeNumber(e.target.value)}
                                 placeholder="Cheque #"
                                 className={inputClass}
                               />
                             </div>
                           )}

                           <div className="flex flex-col justify-end">
                             <Button
                               type="button"
                               onClick={handleRecordRepayment}
                               disabled={
                                 repaymentLoading ||
                                 !repaymentAmount ||
                                 parseFloat(repaymentAmount) <= 0 ||
                                 (viewLoanData &&
                                   parseFloat(repaymentAmount) >
                                     loanBalance(viewLoanData))
                               }
                               className="h-10 w-full rounded-md bg-[var(--aa-navy)] text-white hover:bg-[var(--aa-navy-hover)] disabled:opacity-50"
                             >
                                {repaymentLoading ? "Wait..." : "Post Payment"}
                             </Button>
                           </div>
                         </div>

                         {/* Accounting Treatment — repayment */}
                         <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                           <button
                             type="button"
                             onClick={() => setShowAccountingTreatment((v) => !v)}
                             className="flex w-full items-center justify-between gap-3 bg-slate-50 p-3 text-left hover:bg-slate-100/80"
                           >
                             <div className="flex min-w-0 items-center gap-2">
                               <CreditCard className="h-4 w-4 shrink-0 text-[var(--aa-navy)]" />
                               <div className="min-w-0">
                                 <p className="text-xs font-semibold text-slate-800">
                                   Accounting Treatment
                                 </p>
                                 <p className={hintClass}>
                                   Will post to general ledger on payment
                                 </p>
                               </div>
                             </div>
                             <ChevronDown
                               className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${
                                 showAccountingTreatment ? "rotate-180" : ""
                               }`}
                             />
                           </button>

                           {showAccountingTreatment && (
                             <div className="space-y-2 border-t border-slate-200 p-3">
                               <div className="overflow-hidden rounded-md border border-slate-200 text-sm">
                                 <div className="grid grid-cols-[1fr_auto_auto] gap-2 bg-slate-50 px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                   <span>Account</span>
                                   <span className="w-24 text-right">Debit</span>
                                   <span className="w-24 text-right">Credit</span>
                                 </div>
                                 <div className="grid grid-cols-[1fr_auto_auto] items-center gap-2 border-b border-slate-100 px-3 py-2.5">
                                   <div className="min-w-0">
                                     <p className="truncate text-xs font-semibold text-slate-800">
                                       Dr ·{" "}
                                       {paymentMode === "cash"
                                         ? "Cash"
                                         : paymentMode === "others"
                                           ? "Account Head"
                                           : "Bank"}
                                     </p>
                                     <p className="truncate font-mono text-[10px] text-slate-500">
                                       {paymentMode === "cash"
                                         ? selectedCash?.head ||
                                           selectedCash?.code ||
                                           "Select cash account…"
                                         : paymentMode === "others"
                                           ? selectedOther?.head ||
                                             selectedOther?.code ||
                                             selectedOther?.account_code ||
                                             "Select account head…"
                                           : selectedBank?.account_code ||
                                             selectedBank?.head ||
                                             "Select bank account…"}
                                     </p>
                                   </div>
                                   <span className="w-24 text-right text-xs font-semibold tabular-nums text-slate-900">
                                     {parseFloat(repaymentAmount) > 0 || parseFloat(repaymentProfit) > 0
                                       ? formatCurrency(
                                           (parseFloat(repaymentAmount) || 0) +
                                             (parseFloat(repaymentProfit) || 0),
                                         )
                                       : "—"}
                                   </span>
                                   <span className="w-24 text-right text-xs text-slate-300">—</span>
                                 </div>
                                 <div className="grid grid-cols-[1fr_auto_auto] items-center gap-2 border-b border-slate-100 px-3 py-2.5">
                                   <div className="min-w-0">
                                     <p className="truncate text-xs font-semibold text-slate-800">
                                       Cr · Loan Receivable
                                     </p>
                                     <p className="truncate font-mono text-[10px] text-slate-500">
                                       {viewLoanData.receivableHead ||
                                         viewLoanData.setup?.receivableHead ||
                                         "—"}
                                     </p>
                                   </div>
                                   <span className="w-24 text-right text-xs text-slate-300">—</span>
                                   <span className="w-24 text-right text-xs font-semibold tabular-nums text-slate-900">
                                     {repaymentAmount
                                       ? formatCurrency(parseFloat(repaymentAmount))
                                       : "—"}
                                   </span>
                                 </div>
                                 {parseFloat(repaymentProfit) > 0 && (
                                   <div className="grid grid-cols-[1fr_auto_auto] items-center gap-2 px-3 py-2.5">
                                     <div className="min-w-0">
                                       <p className="truncate text-xs font-semibold text-slate-800">
                                         Cr · Loan Profit
                                       </p>
                                       <p className="truncate font-mono text-[10px] text-slate-500">
                                         {accountHead(findDefaultProfit()) ||
                                           "Set profit account in Settings"}
                                       </p>
                                     </div>
                                     <span className="w-24 text-right text-xs text-slate-300">—</span>
                                     <span className="w-24 text-right text-xs font-semibold tabular-nums text-slate-900">
                                       {formatCurrency(parseFloat(repaymentProfit))}
                                     </span>
                                   </div>
                                 )}
                               </div>
                               {!(viewLoanData.receivableHead ||
                                 viewLoanData.setup?.receivableHead) && (
                                 <p className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
                                   Loan receivable account is missing on this loan.
                                 </p>
                               )}
                             </div>
                           )}
                         </div>
                         
                         {repaymentAmount > 0 && viewLoanData && (
                           <div className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2 text-xs">
                             <div className="flex flex-col">
                               <span className="text-[10px] font-semibold uppercase text-slate-500">New Balance after payment</span>
                               <span
                                 className={`font-semibold tabular-nums ${
                                   parseFloat(repaymentAmount) >
                                   loanBalance(viewLoanData)
                                     ? "text-red-600"
                                     : "text-[var(--aa-navy)]"
                                 }`}
                               >
                                 {formatCurrency(
                                   Math.max(
                                     0,
                                     loanBalance(viewLoanData) -
                                       parseFloat(repaymentAmount || 0),
                                   ),
                                 )}
                               </span>
                             </div>
                           </div>
                         )}
                      </div>
                    )}

                   <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                     <table className="w-full text-sm">
                        <thead className="border-b border-slate-200 bg-slate-50">
                           <tr className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                              <th className="px-4 py-3 text-left">Date</th>
                              <th className="px-4 py-3 text-left">Amount</th>
                              <th className="px-4 py-3 text-left">Method</th>
                              <th className="px-4 py-3 text-right">Reference</th>
                           </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                           {viewLoanData.repayments?.map((rep) => (
                              <tr key={rep.id}>
                                 <td className="px-4 py-3 font-medium text-slate-700">{new Date(rep.createdAt).toLocaleDateString()}</td>
                                 <td className="px-4 py-3 font-semibold tabular-nums text-emerald-600">
                                   {formatCurrency(rep.amount)}
                                   {parseFloat(rep.profit) > 0 && (
                                     <span className="mt-0.5 block text-[10px] font-medium text-slate-500">
                                       Profit {formatCurrency(rep.profit)}
                                     </span>
                                   )}
                                 </td>
                                 <td className="px-4 py-3">
                                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">{rep.paymentMethod}</span>
                                 </td>
                                 <td className="px-4 py-3 text-right">
                                   <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs font-semibold text-slate-800">
                                     {rep.reference ||
                                       viewLoanData.referenceNumber ||
                                       "—"}
                                   </span>
                                 </td>
                              </tr>
                           ))}
                           {(!viewLoanData.repayments || viewLoanData.repayments.length === 0) && (
                              <tr>
                                 <td colSpan={4} className="px-4 py-10 text-center text-xs text-slate-400">No repayment records found</td>
                              </tr>
                           )}
                        </tbody>
                     </table>
                   </div>
                 </>
               )}
            </div>
        </SheetContent>
      </Sheet>
    </div>
  );
};

export default LoanManagement;
