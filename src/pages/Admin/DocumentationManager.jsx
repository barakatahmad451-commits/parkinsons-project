import { useEffect, useRef, useState } from "react";
import { Trash2, Edit2, Plus, Download } from "lucide-react";
import AdminSidebar from "../../components/AdminSidebar";
import { useDarkMode } from "../../context/DarkModeContext";
import { useNotification } from "../../context/NotificationContext";
import {
  apiAdminDocuments,
  apiAdminUploadDocument,
  apiAdminUpdateDocument,
  apiAdminDeleteDocument,
  apiAdminDocumentBlob,
} from "../../utils/api";

const STATUSES = ["Draft", "In Review", "Approved"];

const formatSize = (bytes) => {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
};

export default function DocumentationManager({ setIsLoggedIn }) {
  const { isDarkMode } = useDarkMode();
  const { addNotification } = useNotification();
  const [documents, setDocuments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    apiAdminDocuments()
      .then((res) => setDocuments(res.documents))
      .catch((err) => addNotification(err.message, "error"));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const bgGradient = isDarkMode
    ? "linear-gradient(135deg, #0f1729 0%, rgba(20, 45, 100, 0.8) 100%)"
    : "linear-gradient(135deg, #f0f4f8 0%, #e0eaf5 100%)";

  const textPrimary = isDarkMode ? "white" : "#0f1729";
  const textSecondary = isDarkMode ? "#93c5fd" : "#475569";
  const cardBg = isDarkMode ? "rgba(30, 58, 138, 0.5)" : "rgba(255, 255, 255, 0.8)";
  const cardBorder = isDarkMode ? "1px solid rgba(59, 130, 246, 0.3)" : "1px solid rgba(59, 130, 246, 0.2)";
  const tableRowBg = isDarkMode ? "rgba(59, 130, 246, 0.1)" : "rgba(59, 130, 246, 0.05)";

  const getStatusColor = (status) => {
    switch (status) {
      case "Approved":
        return "#10b981";
      case "In Review":
        return "#f59e0b";
      case "Draft":
        return "#6b7280";
      default:
        return "#ef4444";
    }
  };

  const handleDelete = async (doc) => {
    if (!window.confirm(`Delete "${doc.title}"? The file will be removed from the server.`)) return;
    try {
      await apiAdminDeleteDocument(doc.id);
      setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
      addNotification("Document deleted", "success");
    } catch (err) {
      addNotification(err.message, "error");
    }
  };

  const handleUpload = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      const res = await apiAdminUploadDocument(file, "", "Draft");
      setDocuments((prev) => [res.document, ...prev]);
      addNotification("Document uploaded", "success");
    } catch (err) {
      addNotification(err.message, "error");
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (doc) => {
    try {
      const blob = await apiAdminDocumentBlob(doc.id);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = doc.filename || doc.title;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      addNotification(err.message, "error");
    }
  };

  const handleEdit = async (doc) => {
    const title = window.prompt("Document title:", doc.title);
    if (title === null) return;
    const status = window.prompt(`Status (${STATUSES.join(" / ")}):`, doc.status);
    if (status === null) return;
    if (!STATUSES.includes(status.trim())) {
      addNotification(`Status must be one of: ${STATUSES.join(", ")}`, "error");
      return;
    }
    try {
      const res = await apiAdminUpdateDocument(doc.id, { title: title.trim(), status: status.trim() });
      setDocuments((prev) => prev.map((d) => (d.id === doc.id ? res.document : d)));
      addNotification("Document updated", "success");
    } catch (err) {
      addNotification(err.message, "error");
    }
  };

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: bgGradient }}>
      <AdminSidebar setIsLoggedIn={setIsLoggedIn} />

      <main style={{ flex: 1, padding: "30px", overflowY: "auto" }}>
        <div style={{ maxWidth: "1400px", margin: "0 auto" }}>
          {/* Header */}
          <div style={{ marginBottom: "24px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
            <div>
              <h1 style={{ fontSize: "28px", fontWeight: "700", color: textPrimary, margin: 0 }}>
                Documentation Manager
              </h1>
              <p style={{ color: textSecondary, marginTop: "5px" }}>
                Total Documents: {documents.length}
              </p>
            </div>
            <input ref={fileRef} type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,.png,.jpg,.jpeg" onChange={handleUpload} style={{ display: "none" }} />
            <button
              onClick={() => fileRef.current && fileRef.current.click()}
              disabled={uploading}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                backgroundColor: "#3b82f6",
                color: "white",
                padding: "10px 20px",
                borderRadius: "8px",
                textDecoration: "none",
                fontSize: "14px",
                fontWeight: "600",
                transition: "all 0.3s ease",
                border: "none",
                cursor: "pointer",
              }}
              onMouseEnter={(e) => {
                e.target.style.backgroundColor = "#2563eb";
                e.target.style.transform = "translateY(-2px)";
              }}
              onMouseLeave={(e) => {
                e.target.style.backgroundColor = "#3b82f6";
                e.target.style.transform = "translateY(0)";
              }}
            >
              <Plus size={18} />
              {uploading ? "Uploading..." : "Upload Document"}
            </button>
          </div>

          {/* Documents Grid */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
              gap: "20px",
            }}
          >
            {documents.length === 0 && (
              <p style={{ color: textSecondary }}>No documents yet. Click "Upload Document" to add one.</p>
            )}
            {documents.map((doc) => (
              <div
                key={doc.id}
                style={{
                  background: cardBg,
                  border: cardBorder,
                  borderRadius: "16px",
                  padding: "20px",
                  backdropFilter: "blur(10px)",
                  transition: "all 0.3s ease",
                }}
                onMouseEnter={(e) => {
                  e.target.style.transform = "translateY(-5px)";
                  e.target.style.borderColor = "#3b82f6";
                }}
                onMouseLeave={(e) => {
                  e.target.style.transform = "translateY(0)";
                  e.target.style.borderColor = isDarkMode
                    ? "rgba(59, 130, 246, 0.3)"
                    : "rgba(59, 130, 246, 0.2)";
                }}
              >
                {/* Document Header */}
                <div style={{ marginBottom: "15px" }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "start",
                      marginBottom: "10px",
                    }}
                  >
                    <div
                      style={{
                        backgroundColor: "#3b82f6",
                        color: "white",
                        padding: "6px 12px",
                        borderRadius: "6px",
                        fontSize: "11px",
                        fontWeight: "700",
                      }}
                    >
                      {doc.type}
                    </div>
                    <span
                      style={{
                        color: getStatusColor(doc.status),
                        fontSize: "11px",
                        fontWeight: "700",
                        padding: "6px 12px",
                        borderRadius: "6px",
                        backgroundColor: getStatusColor(doc.status) + "20",
                      }}
                    >
                      {doc.status}
                    </span>
                  </div>
                  <h3 style={{ fontSize: "16px", fontWeight: "700", color: textPrimary, margin: 0 }}>
                    {doc.title}
                  </h3>
                </div>

                {/* Document Info */}
                <div style={{ marginBottom: "15px" }}>
                  <p style={{ fontSize: "12px", color: textSecondary, margin: "5px 0" }}>
                    Uploaded by: {doc.author}
                  </p>
                  <p style={{ fontSize: "12px", color: textSecondary, margin: "5px 0" }}>
                    Size: {formatSize(doc.size)}
                  </p>
                  <p style={{ fontSize: "12px", color: textSecondary, margin: "5px 0" }}>
                    Uploaded: {doc.uploaded}
                  </p>
                </div>

                {/* Actions */}
                <div style={{ display: "flex", gap: "10px" }}>
                  <button
                    onClick={() => handleDownload(doc)}
                    style={{
                      flex: 1,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "6px",
                      backgroundColor: "#3b82f6",
                      color: "white",
                      padding: "8px 12px",
                      borderRadius: "6px",
                      border: "none",
                      cursor: "pointer",
                      fontSize: "12px",
                      fontWeight: "600",
                      transition: "all 0.3s ease",
                    }}
                    onMouseEnter={(e) => {
                      e.target.style.backgroundColor = "#2563eb";
                    }}
                    onMouseLeave={(e) => {
                      e.target.style.backgroundColor = "#3b82f6";
                    }}
                  >
                    <Download size={14} />
                    Download
                  </button>
                  <button
                    onClick={() => handleEdit(doc)}
                    style={{
                      flex: 1,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "6px",
                      backgroundColor: "#10b981",
                      color: "white",
                      padding: "8px 12px",
                      borderRadius: "6px",
                      border: "none",
                      cursor: "pointer",
                      fontSize: "12px",
                      fontWeight: "600",
                      transition: "all 0.3s ease",
                    }}
                    onMouseEnter={(e) => {
                      e.target.style.backgroundColor = "#059669";
                    }}
                    onMouseLeave={(e) => {
                      e.target.style.backgroundColor = "#10b981";
                    }}
                  >
                    <Edit2 size={14} />
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(doc)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: "#ef4444",
                      color: "white",
                      padding: "8px 12px",
                      borderRadius: "6px",
                      border: "none",
                      cursor: "pointer",
                      transition: "all 0.3s ease",
                    }}
                    onMouseEnter={(e) => {
                      e.target.style.backgroundColor = "#dc2626";
                    }}
                    onMouseLeave={(e) => {
                      e.target.style.backgroundColor = "#ef4444";
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
