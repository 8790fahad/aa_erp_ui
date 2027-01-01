import React, { useCallback, useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { toast } from "sonner";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Fingerprint,
  RefreshCw,
  Save,
  Search,
  Wifi,
  WifiOff,
} from "lucide-react";
import { apiURL } from "@/redux/actions/api";
import { getAaBrandColors } from "@/lib/aaBrand";

const emptyForm = {
  id: "",
  name: "ZKTeco Attendance",
  ipAddress: "192.168.1.201",
  port: 4370,
  commKey: "0",
  serialNumber: "",
  mode: "pull",
  enabled: true,
  autoSync: true,
};

const authHeaders = () => ({
  "Content-Type": "application/json",
  authorization: localStorage.getItem("@@__token") || "",
});

const PAGE_SIZE = 5;

const localDateKey = (value = new Date()) => {
  const date = value instanceof Date ? value : new Date(value);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
};

const clockTone = (punch) => {
  const note = String(punch.processNote || "").toLowerCase();
  if (!punch.processed) return "bg-amber-50 text-amber-700";
  if (note.includes("clock out")) return "bg-sky-50 text-sky-700";
  if (note.includes("clock in")) return "bg-emerald-50 text-emerald-700";
  return "bg-slate-100 text-slate-600";
};

const AttendanceDeviceConfig = () => {
  const { user, activeBusiness } = useSelector((state) => state.auth);
  const facilityId = activeBusiness?.id || user?.facilityId;
  const { primaryColor } = getAaBrandColors();
  const [form, setForm] = useState(emptyForm);
  const [devices, setDevices] = useState([]);
  const [punches, setPunches] = useState([]);
  const [punchDate, setPunchDate] = useState(() => localDateKey());
  const [punchSearch, setPunchSearch] = useState("");
  const [punchPage, setPunchPage] = useState(1);
  const [punchPages, setPunchPages] = useState(1);
  const [punchTotal, setPunchTotal] = useState(0);
  const [punchSummary, setPunchSummary] = useState(null);
  const [punchesLoading, setPunchesLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [pinging, setPinging] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [status, setStatus] = useState("");
  const [serverInfo, setServerInfo] = useState(null);

  const loadPunches = useCallback(
    async (page = punchPage, date = punchDate, search = punchSearch) => {
      if (!facilityId) return;
      setPunchesLoading(true);
      try {
        const params = new URLSearchParams({
          facilityId,
          page: String(page),
          limit: String(PAGE_SIZE),
        });
        if (date) params.set("date", date);
        if (search.trim()) params.set("search", search.trim());
        const response = await fetch(
          `${apiURL}/api/hr/zkteco/punches?${params}`,
          { headers: authHeaders() },
        );
        const data = await response.json();
        if (!data.success) throw new Error(data.message || "Could not load punches");
        setPunches(data.data || []);
        setPunchSummary(data.summary || null);
        setPunchTotal(data.pagination?.total || 0);
        setPunchPages(data.pagination?.pages || 1);
        setPunchPage(data.pagination?.page || page);
        if (data.date && data.date !== date) setPunchDate(data.date);
      } catch (error) {
        toast.error(error.message || "Could not load device punches");
      } finally {
        setPunchesLoading(false);
      }
    },
    [facilityId, punchDate, punchPage, punchSearch],
  );

  const load = useCallback(async () => {
    if (!facilityId) return;
    try {
      const [deviceRes, serverRes] = await Promise.all([
        fetch(
          `${apiURL}/api/hr/zkteco/devices?facilityId=${encodeURIComponent(facilityId)}`,
          { headers: authHeaders() },
        ),
        fetch(
          `${apiURL}/api/hr/zkteco/server-info?facilityId=${encodeURIComponent(facilityId)}`,
          { headers: authHeaders() },
        ),
      ]);
      const deviceData = await deviceRes.json();
      const serverData = await serverRes.json();
      if (serverData.success) setServerInfo(serverData.data);
      const list = deviceData.data || [];
      setDevices(list);
      if (list[0]) {
        setForm({
          id: list[0].id,
          name: list[0].name || emptyForm.name,
          ipAddress: list[0].ipAddress || emptyForm.ipAddress,
          port: list[0].port || 4370,
          commKey: "",
          serialNumber: list[0].serialNumber || "",
          mode: list[0].mode || "pull",
          enabled: list[0].enabled !== false,
          autoSync: list[0].autoSync !== false,
        });
        setStatus(
          list[0].lastError
            ? list[0].lastError
            : list[0].lastSyncAt
              ? `Last sync: ${new Date(list[0].lastSyncAt).toLocaleString()}`
              : "Saved. Test the connection after the device is on the network.",
        );
      }
    } catch (error) {
      toast.error("Could not load device configuration");
    }
  }, [facilityId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    loadPunches(punchPage, punchDate, punchSearch);
  }, [facilityId, punchPage, punchDate]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const save = async () => {
    if (!facilityId) {
      toast.error("Select a business first");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(`${apiURL}/api/hr/zkteco/devices`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          ...form,
          facilityId,
          createdBy: user?.id,
          updatedBy: user?.id,
        }),
      });
      const data = await response.json();
      if (!data.success) throw new Error(data.message || "Save failed");
      toast.success("Device configuration saved");
      await load();
    } catch (error) {
      toast.error(error.message || "Could not save device configuration");
    } finally {
      setLoading(false);
    }
  };

  const pingApiAndDevice = async () => {
    setPinging(true);
    try {
      const apiPing = await fetch(`${apiURL}/health`);
      const apiData = await apiPing.json().catch(() => ({}));
      if (!apiPing.ok || !apiData.ok || !apiData.features?.zktecoEnroll) {
        throw new Error(
          "API is running an older version. Restart the AA ERP API, then ping again.",
        );
      }
      const response = await fetch(`${apiURL}/api/hr/zkteco/devices/ping`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          facilityId,
          ipAddress: form.ipAddress,
          port: form.port,
        }),
      });
      const data = await response.json();
      const message = `API ready. ${data.message || "Device ping finished"}`;
      setStatus(message);
      if (!data.success) throw new Error(data.message || "Device did not answer ping");
      toast.success(message);
    } catch (error) {
      setStatus(error.message);
      toast.error(error.message || "Ping failed");
    } finally {
      setPinging(false);
    }
  };

  const testConnection = async () => {
    setTesting(true);
    try {
      const endpoint = form.id
        ? `${apiURL}/api/hr/zkteco/devices/${form.id}/test`
        : `${apiURL}/api/hr/zkteco/devices/test`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          facilityId,
          ipAddress: form.ipAddress,
          port: form.port,
          commKey: form.commKey || "0",
        }),
      });
      const data = await response.json();
      if (!data.success) throw new Error(data.message || "Connection failed");
      setStatus(
        `Connected to ${form.ipAddress}:${form.port}. Users: ${data.data?.users || 0}, logs: ${data.data?.records || 0}`,
      );
      toast.success("Device connected");
    } catch (error) {
      setStatus(error.message);
      toast.error(error.message || "Could not connect to device");
    } finally {
      setTesting(false);
    }
  };

  const syncNow = async () => {
    if (!form.id) {
      toast.error("Save the device configuration first");
      return;
    }
    setSyncing(true);
    try {
      const response = await fetch(
        `${apiURL}/api/hr/zkteco/devices/${form.id}/sync`,
        {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({ facilityId }),
        },
      );
      const data = await response.json();
      if (!data.success) throw new Error(data.message || "Sync failed");
      toast.success(
        `Synced ${data.data?.stored || 0} new punch(es), ${data.data?.matched || 0} matched`,
      );
      await load();
      await loadPunches(1, punchDate, punchSearch);
      window.dispatchEvent(new CustomEvent("attendanceUpdated"));
    } catch (error) {
      toast.error(error.message || "Could not sync device");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center gap-2 mb-4">
          <Fingerprint className="h-5 w-5" style={{ color: primaryColor }} />
          <div>
            <h2 className="text-lg font-black uppercase tracking-tight">
              ZKTeco Device Config
            </h2>
            <p className="text-xs text-muted-foreground">
              Connect the attendance machine by IP and import punches into AA ERP
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="text-sm font-medium">
            Device name
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2"
              value={form.name}
              onChange={(e) => updateField("name", e.target.value)}
            />
          </label>
          <label className="text-sm font-medium">
            Mode
            <select
              className="mt-1 w-full border rounded-lg px-3 py-2"
              value={form.mode}
              onChange={(e) => updateField("mode", e.target.value)}
            >
              <option value="pull">Pull by IP</option>
              <option value="push">Push / ADMS</option>
            </select>
          </label>
          <label className="text-sm font-medium">
            IP address
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2"
              value={form.ipAddress}
              onChange={(e) => updateField("ipAddress", e.target.value)}
            />
          </label>
          <label className="text-sm font-medium">
            Port
            <input
              type="number"
              className="mt-1 w-full border rounded-lg px-3 py-2"
              value={form.port}
              onChange={(e) => updateField("port", e.target.value)}
            />
          </label>
          <label className="text-sm font-medium">
            Comm Key
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2"
              value={form.commKey}
              placeholder="Leave blank to keep saved key"
              onChange={(e) => updateField("commKey", e.target.value)}
            />
          </label>
          <label className="text-sm font-medium">
            Serial number
            <input
              className="mt-1 w-full border rounded-lg px-3 py-2"
              value={form.serialNumber}
              placeholder="Required for Push / ADMS"
              onChange={(e) => updateField("serialNumber", e.target.value)}
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-4 mt-4 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => updateField("enabled", e.target.checked)}
            />
            Enabled
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.autoSync}
              onChange={(e) => updateField("autoSync", e.target.checked)}
            />
            Auto sync every 2 minutes
          </label>
        </div>

        <div className="flex flex-wrap gap-2 mt-5">
          <button
            type="button"
            onClick={save}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-white text-sm font-semibold"
            style={{ backgroundColor: primaryColor }}
          >
            <Save className="h-4 w-4" />
            {loading ? "Saving..." : "Save config"}
          </button>
          <button
            type="button"
            onClick={pingApiAndDevice}
            disabled={pinging}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-semibold"
          >
            {pinging ? <WifiOff className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
            {pinging ? "Pinging..." : "Ping API and device"}
          </button>
          <button
            type="button"
            onClick={testConnection}
            disabled={testing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-semibold"
          >
            {testing ? <WifiOff className="h-4 w-4" /> : <Wifi className="h-4 w-4" />}
            {testing ? "Testing..." : "Test connection"}
          </button>
          <button
            type="button"
            onClick={syncNow}
            disabled={syncing}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-semibold"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing..." : "Sync now"}
          </button>
        </div>

        {status ? (
          <p className="mt-4 text-sm text-slate-600 bg-slate-50 rounded-lg px-3 py-2">
            {status}
          </p>
        ) : null}

        <div className="mt-5 text-xs text-slate-500 space-y-1">
          <p>Device user ID can be only the number. Example: 0027 matches EMP-0027. If the number is not found, the punch stays Unmatched.</p>
          <p>If staff punch several times, AA ERP reconciles the day: earliest punch is Clock In, latest punch is Clock Out. Example: 7:00, 8:00, 4:00, 5:00 → In 7:00, Out 5:00.</p>
          <p>Auto sync pulls new punches from the device every 2 minutes, then reconciles clock in and clock out.</p>
          <p>Pull mode needs this API server to reach {form.ipAddress}:{form.port}.</p>
          <p>
            Push mode: on the device open Comm → Cloud Server, set ADMS, server
            IP of this API, port 42844.
          </p>
          {serverInfo ? (
            <>
              <p>Local API: {serverInfo.localApi}</p>
              <p>Production API: {serverInfo.productionApi}</p>
              <p>Current API: {serverInfo.currentApi || apiURL}</p>
              <p>
                Enroll fingerprint: POST {apiURL}
                /api/hr/zkteco/employees/:employeeId/enroll
              </p>
              <p>API ping: GET {apiURL}/health</p>
              <p>Attendance API ping: GET {apiURL}/api/hr/zkteco/ping</p>
              <p>Device ping: POST {apiURL}/api/hr/zkteco/devices/ping</p>
            </>
          ) : null}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between mb-4">
          <div>
            <h3 className="text-sm font-black uppercase tracking-widest">
              Recent device punches
            </h3>
            <p className="text-xs text-muted-foreground mt-1">
              Shows today's punches by default. Pick another date, then Fetch.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs font-semibold text-slate-600">
              Date
              <div className="relative mt-1">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="date"
                  className="border rounded-lg pl-9 pr-3 py-2 text-sm"
                  value={punchDate || localDateKey()}
                  onChange={(e) => {
                    setPunchPage(1);
                    setPunchDate(e.target.value);
                  }}
                />
              </div>
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Search
              <div className="relative mt-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Name or device ID"
                  className="border rounded-lg pl-9 pr-3 py-2 text-sm w-48"
                  value={punchSearch}
                  onChange={(e) => setPunchSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      setPunchPage(1);
                      loadPunches(1, punchDate, punchSearch);
                    }
                  }}
                />
              </div>
            </label>
            <button
              type="button"
              onClick={() => {
                setPunchPage(1);
                loadPunches(1, punchDate, punchSearch);
              }}
              className="h-10 px-4 rounded-lg text-white text-sm font-semibold"
              style={{ backgroundColor: primaryColor }}
            >
              Fetch
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-4">
          {[
            { label: "Punches", value: punchSummary?.total || 0 },
            { label: "Matched", value: punchSummary?.matched || 0 },
            { label: "Unmatched", value: punchSummary?.unmatched || 0 },
            { label: "Clock in", value: punchSummary?.clockIn || 0 },
            { label: "Clock out", value: punchSummary?.clockOut || 0 },
          ].map((card) => (
            <div key={card.label} className="rounded-xl border bg-slate-50 px-3 py-2">
              <p className="text-[10px] uppercase tracking-widest text-slate-500 font-bold">
                {card.label}
              </p>
              <p className="text-lg font-black" style={{ color: primaryColor }}>
                {card.value}
              </p>
            </div>
          ))}
        </div>

        {punchesLoading ? (
          <div className="flex items-center justify-center h-40">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2" style={{ borderColor: primaryColor }} />
          </div>
        ) : punches.length === 0 ? (
          <p className="text-sm text-muted-foreground py-8 text-center">
            No punches on {punchDate || "this date"}. Choose another date, then Fetch.
          </p>
        ) : (
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-widest text-slate-500 bg-slate-50">
                  <th className="px-3 py-3">Time</th>
                  <th className="px-3 py-3">Device ID</th>
                  <th className="px-3 py-3">Employee</th>
                  <th className="px-3 py-3">Clock</th>
                  <th className="px-3 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {punches.map((punch) => {
                  const punchAt = new Date(punch.punchTime);
                  const employeeName = punch.employee
                    ? `${punch.employee.firstName || ""} ${punch.employee.lastName || ""}`
                        .replace(/\s+/g, " ")
                        .trim()
                    : "Unmatched";
                  return (
                    <tr key={punch.id} className="border-t hover:bg-slate-50/70">
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {punchAt.toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </div>
                        <div className="text-xs text-slate-500">
                          {punchAt.toLocaleDateString()}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-semibold">{punch.deviceUserId}</td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-slate-900">{employeeName}</div>
                        <div className="text-xs text-slate-500">
                          {punch.employee?.employeeId || "No employee match"}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <span className={`inline-flex px-2 py-1 rounded-full text-[11px] font-bold ${clockTone(punch)}`}>
                          {punch.processed ? punch.processNote || "Punch" : "Unmatched"}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex px-2 py-1 rounded-full text-[11px] font-bold ${
                            punch.processed
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {punch.processed ? "Mapped" : "Unmatched"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mt-4">
          <p className="text-xs text-slate-500">
            {punchTotal
              ? `Showing page ${punchPage} of ${punchPages} · ${punchTotal} punch${punchTotal === 1 ? "" : "es"} on ${punchDate}`
              : `No punches on ${punchDate || "this date"}`}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={punchPage <= 1 || punchesLoading}
              onClick={() => setPunchPage((page) => Math.max(page - 1, 1))}
              className="inline-flex items-center gap-1 px-3 py-2 border rounded-lg text-sm disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </button>
            <span className="text-sm font-semibold px-2">
              {punchPage} / {punchPages}
            </span>
            <button
              type="button"
              disabled={punchPage >= punchPages || punchesLoading}
              onClick={() => setPunchPage((page) => Math.min(page + 1, punchPages))}
              className="inline-flex items-center gap-1 px-3 py-2 border rounded-lg text-sm disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {devices.length > 1 ? (
          <p className="text-xs text-muted-foreground mt-3">
            {devices.length} devices saved for this business. The form edits the
            latest device.
          </p>
        ) : null}
      </div>
    </div>
  );
};

export default AttendanceDeviceConfig;
