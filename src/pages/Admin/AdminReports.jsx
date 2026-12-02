import { useEffect, useRef, useState } from "react";
import { Download, Trash2, Search, Play, Square } from "lucide-react";
import AdminSidebar from "../../components/AdminSidebar";
import { useDarkMode } from "../../context/DarkModeContext";
import { useNotification } from "../../context/NotificationContext";
import {
  apiAdminAnalyses,
  apiAdminActivity,
  apiAdminUsers,
  apiDeleteAnalysis,
  apiAudioBlob,
  toPrediction,
  statusColor,
  formatDateTime,
  ACTION_LABELS,
  STATUS_LIST,
} from "../../utils/api";
import { generateReport } from "../../utils/report";

const TITLES = {
  analysis: ["Analysis Reports", "Every voice analysis done on the platform"],
  export: ["Export Data", "Download platform data as CSV files"],
  activity: ["Activity Log", "Sign-ups, sign-ins and actions, newest first"],
};

const csvCell = (value) => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const downloadFile = (filename, content, type = "text/csv") => {
  const element = document.createElement("a");
  element.href = URL.createObjectURL(new Blob([content], { type }));
  element.download = filename;
  document.body.appendChild(element);
  element.click();
  document.body.removeChild(element);
};

const toCsv = (headers, rows) => [headers.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\n");

export default function AdminReports({ setIsLoggedIn, view = "analysis" }) {
  const { isDarkMode } = useDarkMode();
  const { addNotification } = useNotification();
  const [analyses, setAnalyses] = useState([]);
  const [activity, setActivity] = useState([]);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [playing, setPlaying] = useState(null);
  const audioRef = useRef(null);

  const load = () => {
    if (view === "activity") {
      apiAdminActivity(300).then((res) => setActivity(res.activity)).catch((err) => addNotification(err.message, "error"));
    } else {
      apiAdminAnalyses({ status, limit: 500 }).then((res) => setAnalyses(res.analyses)).catch((err) => addNotification(err.message, "error"));
    }
  };

  useEffect(() => {
    load();
    return () => {
      if (audioRef.current) audioRef.current.pause();
    };
  }, [view, status]); // eslint-disable-line react-hooks/exhaustive-deps

  const bgGradient = isDarkMode
    ? "linear-gradient(135deg, #0f1729 0%, rgba(20, 45, 100, 0.8) 100%)"
    : "linear-gradient(135deg, #f0f4f8 0%, #e0eaf5 100%)";
  const textPrimary = isDarkMode ? "white" : "#0f1729";
  const textSecondary = isDarkMode ? "#93c5fd" : "#475569";
  const cardBg = isDarkMode ? "rgba(30, 58, 138, 0.5)" : "rgba(255, 255, 255, 0.8)";
  const cardBorder = isDarkMode ? "1px solid rgba(59, 130, 246, 0.3)" : "1px solid rgba(59, 130, 246, 0.2)";
  const tableRowBg = isDarkMode ? "rgba(59, 130, 246, 0.1)" : "rgba(59, 130, 246, 0.05)";
  const th = { padding: "15px", textAlign: "left", color: textSecondary, fontWeight: "600", fontSize: "12px" };
  const td = { padding: "15px", color: textSecondary, fontSize: "14px" };

  const q = search.trim().toLowerCase();
  const shownAnalyses = analyses.filter(
    (a) => !q || `${a.user_name} ${a.user_email} ${a.status} #${a.id}`.toLowerCase().includes(q)
  );
  const shownActivity = activity.filter(
    (a) => !q || `${a.user_name || ""} ${a.email || ""} ${ACTION_LABELS[a.action] || a.action} ${a.detail}`.toLowerCase().includes(q)
  );

  const handleDelete = async (a) => {
    if (!window.confirm(`Delete analysis #${a.id} and its recordings? This cannot be undone.`)) return;
    try {
      await apiDeleteAnalysis(a.id);
      setAnalyses((prev) => prev.filter((x) => x.id !== a.id));
      addNotification("Analysis deleted", "success");
    } catch (err) {
      addNotification(err.message, "error");
    }
  };

  const handleDownload = (a) => {
    downloadFile(`PD-Analysis-Report-${a.id}.txt`, generateReport(toPrediction(a)), "text/plain");
  };

  const togglePlay = async (a, index) => {
    const key = `${a.id}-${index}`;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (playing === key) {
      setPlaying(null);
      return;
    }
    try {
      const blob = await apiAudioBlob(a.id, index);
      const audio = new Audio(URL.createObjectURL(blob));
      audio.onended = () => setPlaying(null);
      audioRef.current = audio;
      setPlaying(key);
      await audio.play();
    } catch (err) {
      setPlaying(null);
      addNotification(err.message || "Could not play this recording", "error");
    }
  };

  const exportUsers = async () => {
    try {
      const { users } = await apiAdminUsers();
      downloadFile(
        "users.csv",
        toCsv(
          ["ID", "Name", "Email", "Role", "Status", "Joined", "Last login", "Analyses"],
          users.map((u) => [u.id, u.name, u.email, u.role, u.status, u.created_at, u.last_login_at, u.analysis_count])
        )
      );
    } catch (err) {
      addNotification(err.message, "error");
    }
  };

  const exportAnalyses = async () => {
    try {
      const { analyses: all } = await apiAdminAnalyses({ limit: 1000 });
      downloadFile(
        "analyses.csv",
        toCsv(
          ["ID", "Date", "User", "Email", "Status", "PD score %", "Recordings"],
          all.map((a) => [a.id, a.created_at, a.user_name, a.user_email, a.status, a.score_percent, a.n_recordings])
        )
      );
    } catch (err) {
      addNotification(err.message, "error");
    }
  };

  const exportActivity = async () => {
    try {
      const { activity: all } = await apiAdminActivity(500);
      downloadFile(
        "activity.csv",
        toCsv(
          ["ID", "Time", "User", "Email", "Action", "Detail", "IP"],
          all.map((a) => [a.id, a.created_at, a.user_name, a.email, a.action, a.detail, a.ip])
        )
      );
    } catch (err) {
      addNotification(err.message, "error");
    }
  };

  const [title, subtitle] = TITLES[view] || TITLES.analysis;

  const tableCard = (children) => (
    <div style={{ background: cardBg, border: cardBorder, borderRadius: "16px", backdropFilter: "blur(10px)", overflow: "hidden" }}>
      <div style={{ overflowX: "auto" }}>{children}</div>
    </div>
  );

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: bgGradient }}>
      <AdminSidebar setIsLoggedIn={setIsLoggedIn} />

      <main style={{ flex: 1, padding: "30px", overflowY: "auto", minWidth: 0 }}>
        <div style={{ maxWidth: "1400px", margin: "0 auto" }}>
          <div style={{ marginBottom: "24px" }}>
            <h1 style={{ fontSize: "28px", fontWeight: "700", color: textPrimary, margin: 0 }}>{title}</h1>
            <p style={{ color: textSecondary, marginTop: "5px" }}>{subtitle}</p>
          </div>

          {view === "export" ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "20px" }}>
              {[
                { label: "Users", text: "All accounts with role, status and last sign-in", run: exportUsers },
                { label: "Analyses", text: "All analyses with user, result and score", run: exportAnalyses },
                { label: "Activity Log", text: "Latest 500 sign-ups, sign-ins and actions", run: exportActivity },
              ].map((item) => (
                <div key={item.label} style={{ background: cardBg, border: cardBorder, borderRadius: "16px", padding: "24px" }}>
                  <h3 style={{ color: textPrimary, margin: "0 0 8px 0" }}>{item.label}</h3>
                  <p style={{ color: textSecondary, fontSize: "14px", margin: "0 0 20px 0" }}>{item.text}</p>
                  <button
                    onClick={item.run}
                    style={{ display: "flex", alignItems: "center", gap: "8px", backgroundColor: "#3b82f6", color: "white", border: "none", padding: "10px 18px", borderRadius: "8px", fontWeight: "600", cursor: "pointer" }}
                  >
                    <Download size={16} /> Download CSV
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <>
              <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginBottom: "20px" }}>
                <div style={{ flex: 1, minWidth: "240px", background: cardBg, border: cardBorder, borderRadius: "16px", padding: "12px 15px", display: "flex", alignItems: "center", gap: "10px" }}>
                  <Search size={18} color={textSecondary} />
                  <input
                    type="text"
                    placeholder={view === "activity" ? "Search activity..." : "Search by user, email or result..."}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    style={{ flex: 1, backgroundColor: "transparent", border: "none", color: textPrimary, fontSize: "14px", outline: "none" }}
                  />
                </div>
                {view === "analysis" && (
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    style={{ padding: "12px", borderRadius: "12px", border: cardBorder, background: cardBg, color: textPrimary, fontSize: "14px" }}
                  >
                    <option value="">All results</option>
                    {STATUS_LIST.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                )}
              </div>

              {view === "analysis" ? (
                tableCard(
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ borderBottom: cardBorder }}>
                        {["ID", "Date", "User", "Result", "PD Score", "Recordings", "Actions"].map((h) => (
                          <th key={h} style={{ ...th, textAlign: h === "Actions" ? "center" : "left" }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {shownAnalyses.length === 0 && (
                        <tr><td colSpan={7} style={{ ...td, textAlign: "center" }}>No analyses found.</td></tr>
                      )}
                      {shownAnalyses.map((a, idx) => (
                        <tr key={a.id} style={{ borderBottom: cardBorder, backgroundColor: idx % 2 === 0 ? tableRowBg : "transparent" }}>
                          <td style={td}>#{a.id}</td>
                          <td style={td}>{formatDateTime(a.created_at)}</td>
                          <td style={{ ...td, color: textPrimary }}>
                            {a.user_name}
                            <div style={{ color: textSecondary, fontSize: "12px" }}>{a.user_email}</div>
                          </td>
                          <td style={td}>
                            <span style={{ color: statusColor(a.status), fontWeight: "600" }}>{a.status}</span>
                          </td>
                          <td style={td}>{a.score_percent}%</td>
                          <td style={td}>
                            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                              {a.recordings.map((r, i) => (
                                <button
                                  key={i}
                                  disabled={!r.has_audio}
                                  onClick={() => togglePlay(a, i)}
                                  title={`${r.name} (${Math.round(r.score * 100)}%)`}
                                  style={{ display: "flex", alignItems: "center", gap: "4px", padding: "4px 8px", borderRadius: "6px", border: "1px solid rgba(59, 130, 246, 0.4)", backgroundColor: "transparent", color: "#3b82f6", cursor: r.has_audio ? "pointer" : "not-allowed", fontSize: "12px", opacity: r.has_audio ? 1 : 0.4 }}
                                >
                                  {playing === `${a.id}-${i}` ? <Square size={12} /> : <Play size={12} />} {i + 1}
                                </button>
                              ))}
                            </div>
                          </td>
                          <td style={{ ...td, textAlign: "center" }}>
                            <button onClick={() => handleDownload(a)} title="Download report" style={{ backgroundColor: "transparent", border: "none", color: "#3b82f6", cursor: "pointer", marginRight: "10px" }}>
                              <Download size={16} />
                            </button>
                            <button onClick={() => handleDelete(a)} title="Delete" style={{ backgroundColor: "transparent", border: "none", color: "#ef4444", cursor: "pointer" }}>
                              <Trash2 size={16} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              ) : (
                tableCard(
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ borderBottom: cardBorder }}>
                        {["Time", "User", "Action", "Details", "IP"].map((h) => (
                          <th key={h} style={th}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {shownActivity.length === 0 && (
                        <tr><td colSpan={5} style={{ ...td, textAlign: "center" }}>No activity found.</td></tr>
                      )}
                      {shownActivity.map((a, idx) => (
                        <tr key={a.id} style={{ borderBottom: cardBorder, backgroundColor: idx % 2 === 0 ? tableRowBg : "transparent" }}>
                          <td style={td}>{formatDateTime(a.created_at)}</td>
                          <td style={{ ...td, color: textPrimary }}>
                            {a.user_name || a.email || "Unknown"}
                            {a.user_name && <div style={{ color: textSecondary, fontSize: "12px" }}>{a.email}</div>}
                          </td>
                          <td style={{ ...td, color: a.action === "login_failed" || a.action === "login_blocked" ? "#ef4444" : textPrimary }}>
                            {ACTION_LABELS[a.action] || a.action}
                          </td>
                          <td style={td}>{a.detail}</td>
                          <td style={td}>{a.ip || "-"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
