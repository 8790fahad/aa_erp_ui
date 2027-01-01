import React, { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Download,
  RefreshCw,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getAaBrandColors } from "@/lib/aaBrand";
import { _fetchApi } from "@/redux/actions/api";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const authHeaders = () => ({
  authorization: localStorage.getItem("@@__token") || "",
});

const statusClass = (status) => {
  if (status === "Present") return "bg-emerald-50 text-emerald-700";
  if (status === "Late") return "bg-amber-50 text-amber-700";
  if (status === "Half Day") return "bg-orange-50 text-orange-700";
  if (status === "On Leave") return "bg-sky-50 text-sky-700";
  if (status === "Absent") return "bg-rose-50 text-rose-700";
  return "bg-slate-50 text-slate-500";
};

const AttendanceMonthlyReport = () => {
  const { user, activeBusiness } = useSelector((state) => state.auth);
  const facilityId = activeBusiness?.id || user?.facilityId || "";
  const { primaryColor, brandButtonStyle } = getAaBrandColors();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [personType, setPersonType] = useState("employee");
  const [departmentId, setDepartmentId] = useState("");
  const [departments, setDepartments] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState(null);
  const [expandedId, setExpandedId] = useState("");

  const years = useMemo(() => {
    const current = now.getFullYear();
    return [current, current - 1, current - 2];
  }, []);

  const loadDepartments = () => {
    if (!facilityId) return;
    _fetchApi(
      `/api/get/department?facilityId=${facilityId}`,
      (data) => {
        if (data.success) setDepartments(data.results || []);
      },
      () => {},
    );
  };

  const loadReport = async () => {
    if (!facilityId) {
      toast.error("Facility ID not available. Please check your login status.");
      return;
    }
    setLoading(true);
    try {
      const params = new URLSearchParams({
        facilityId,
        month: String(month),
        year: String(year),
        personType,
      });
      if (departmentId) params.append("departmentId", departmentId);
      const response = await fetch(`/api/hr/attendance/monthly-report?${params}`, {
        headers: authHeaders(),
      });
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      if (!data.success) {
        throw new Error(data.message || "Could not load monthly report");
      }
      setReport(data.data);
    } catch (error) {
      toast.error(error.message || "Could not load monthly report");
      setReport(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDepartments();
  }, [facilityId]);

  useEffect(() => {
    loadReport();
  }, [facilityId, month, year, personType, departmentId]);

  const employees = useMemo(() => {
    const rows = report?.employees || [];
    const query = searchTerm.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter((row) => {
      const fullName = `${row.firstName || ""} ${row.lastName || ""}`
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
      return (
        fullName.includes(query) ||
        String(row.employeeId || "")
          .toLowerCase()
          .includes(query)
      );
    });
  }, [report, searchTerm]);

  const exportCsv = () => {
    if (!employees.length) {
      toast.error("No monthly attendance rows to export");
      return;
    }
    const header = [
      "Employee ID",
      "Name",
      "Department",
      "Working Days",
      "Present",
      "Absent",
      "Leave",
      "Late",
      "Incomplete",
      "Total Hours",
      "Overtime",
      "Attendance Rate",
    ];
    const lines = employees.map((row) =>
      [
        row.employeeId,
        `${row.firstName || ""} ${row.lastName || ""}`.replace(/\s+/g, " ").trim(),
        row.department?.departmentName || "",
        row.workingDays,
        row.presentDays,
        row.absentDays,
        row.leaveDays,
        row.lateDays,
        row.incompleteDays,
        row.totalHours,
        row.overtimeHours,
        `${row.attendanceRate}%`,
      ]
        .map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`)
        .join(","),
    );
    const blob = new Blob([[header.join(","), ...lines].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `attendance-month-${year}-${String(month).padStart(2, "0")}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const summary = report?.summary || {};

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-xl font-black uppercase tracking-tight text-slate-900">
            End of Month Report
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Monthly attendance summary with clock in, clock out, present days, and absences.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className="border rounded-lg px-3 py-2 text-sm"
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
          >
            {MONTHS.map((label, index) => (
              <option key={label} value={index + 1}>
                {label}
              </option>
            ))}
          </select>
          <select
            className="border rounded-lg px-3 py-2 text-sm"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {years.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
          <select
            className="border rounded-lg px-3 py-2 text-sm"
            value={personType}
            onChange={(e) => setPersonType(e.target.value)}
          >
            <option value="employee">Employees</option>
            <option value="associate">Business Associates</option>
            <option value="all">All</option>
          </select>
          <select
            className="border rounded-lg px-3 py-2 text-sm"
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
          >
            <option value="">All Departments</option>
            {departments.map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.departmentName || dept.name}
              </option>
            ))}
          </select>
          <Button
            type="button"
            onClick={loadReport}
            className="h-10 text-white"
            style={brandButtonStyle}
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <button
            type="button"
            onClick={exportCsv}
            className="h-10 px-4 border rounded-lg text-sm font-semibold flex items-center gap-2"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          { label: "Working Days", value: summary.workingDays || 0 },
          { label: "Present Days", value: summary.presentDays || 0 },
          { label: "Absent Days", value: summary.absentDays || 0 },
          { label: "Leave Days", value: summary.leaveDays || 0 },
          { label: "No Clock Out", value: summary.incompleteDays || 0 },
          { label: "Total Hours", value: summary.totalHours || 0 },
        ].map((card) => (
          <div
            key={card.label}
            className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm"
          >
            <p className="text-[11px] uppercase tracking-widest text-slate-500 font-bold">
              {card.label}
            </p>
            <p className="text-2xl font-black mt-1" style={{ color: primaryColor }}>
              {card.value}
            </p>
          </div>
        ))}
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
        <input
          type="text"
          placeholder="Search employee name or ID..."
          className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-48">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[color:var(--app-primary)]" />
          </div>
        ) : employees.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No employees found for this month.
          </div>
        ) : (
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-widest text-slate-500 bg-slate-50">
                  <th className="px-4 py-3 w-8" />
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Working</th>
                  <th className="px-4 py-3">Present</th>
                  <th className="px-4 py-3">Absent</th>
                  <th className="px-4 py-3">Leave</th>
                  <th className="px-4 py-3">No Clock Out</th>
                  <th className="px-4 py-3">Hours</th>
                  <th className="px-4 py-3">Overtime</th>
                  <th className="px-4 py-3">Rate</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((row) => {
                  const open = expandedId === row.id;
                  return (
                    <React.Fragment key={row.id}>
                      <tr
                        className="border-t cursor-pointer hover:bg-slate-50"
                        onClick={() => setExpandedId(open ? "" : row.id)}
                      >
                        <td className="px-4 py-3 text-slate-400">
                          {open ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {row.firstName} {row.lastName}
                          </div>
                          <div className="text-xs text-slate-500">
                            {row.employeeId}
                            {row.department?.departmentName
                              ? ` · ${row.department.departmentName}`
                              : ""}
                          </div>
                        </td>
                        <td className="px-4 py-3">{row.workingDays}</td>
                        <td className="px-4 py-3 text-emerald-700 font-semibold">
                          {row.presentDays}
                        </td>
                        <td className="px-4 py-3 text-rose-700 font-semibold">
                          {row.absentDays}
                        </td>
                        <td className="px-4 py-3">{row.leaveDays}</td>
                        <td className="px-4 py-3">{row.incompleteDays}</td>
                        <td className="px-4 py-3">{row.totalHours}</td>
                        <td className="px-4 py-3">{row.overtimeHours}</td>
                        <td className="px-4 py-3 font-semibold">{row.attendanceRate}%</td>
                      </tr>
                      {open ? (
                        <tr className="border-t bg-slate-50/70">
                          <td colSpan={10} className="px-4 py-4">
                            <div className="flex items-center gap-2 mb-3 text-xs font-bold uppercase tracking-widest text-slate-500">
                              <CalendarDays className="h-4 w-4" />
                              Daily clock in / clock out
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                              {row.days
                                .filter(
                                  (day) =>
                                    day.status !== "Weekend" &&
                                    day.status !== "Off",
                                )
                                .map((day) => (
                                  <div
                                    key={day.date}
                                    className="bg-white border rounded-xl px-3 py-2 flex items-center justify-between gap-3"
                                  >
                                    <div>
                                      <div className="font-semibold text-slate-800">
                                        {day.date}
                                      </div>
                                      <div className="text-xs text-slate-500">
                                        In {day.clockInTime || "-"} · Out{" "}
                                        {day.clockOutTime || "-"}
                                      </div>
                                    </div>
                                    <span
                                      className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${statusClass(
                                        day.status,
                                      )}`}
                                    >
                                      {day.status}
                                    </span>
                                  </div>
                                ))}
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AttendanceMonthlyReport;
