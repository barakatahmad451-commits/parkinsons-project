import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Trash2, Edit2, Plus, Search, Shield, Key } from "lucide-react";
import AdminSidebar from "../../components/AdminSidebar";
import { useDarkMode } from "../../context/DarkModeContext";
import { useNotification } from "../../context/NotificationContext";
import {
  apiAdminUsers,
  apiAdminCreateUser,
  apiAdminUpdateUser,
  apiAdminDeleteUser,
  formatDate,
  formatDateTime,
} from "../../utils/api";

export default function UserManagement({ setIsLoggedIn }) {
  const { isDarkMode } = useDarkMode();
  const [searchTerm, setSearchTerm] = useState("");
  const { addNotification } = useNotification();
  const location = useLocation();
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [showAdd, setShowAdd] = useState(location.pathname.endsWith("/add"));
  const [newUser, setNewUser] = useState({ name: "", email: "", password: "", role: "user" });
  const [isSaving, setIsSaving] = useState(false);

  const loadUsers = () =>
    apiAdminUsers()
      .then((res) => setUsers(res.users))
      .catch((err) => addNotification(err.message, "error"));

  useEffect(() => {
    loadUsers();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setShowAdd(location.pathname.endsWith("/add"));
  }, [location.pathname]);

  const closeAdd = () => {
    setShowAdd(false);
    setNewUser({ name: "", email: "", password: "", role: "user" });
    if (location.pathname.endsWith("/add")) navigate("/admin/users");
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await apiAdminCreateUser(newUser);
      addNotification("User created", "success");
      closeAdd();
      loadUsers();
    } catch (err) {
      addNotification(err.message, "error");
    } finally {
      setIsSaving(false);
    }
  };

  const bgGradient = isDarkMode
    ? "linear-gradient(135deg, #0f1729 0%, rgba(20, 45, 100, 0.8) 100%)"
    : "linear-gradient(135deg, #f0f4f8 0%, #e0eaf5 100%)";

  const textPrimary = isDarkMode ? "white" : "#0f1729";
  const textSecondary = isDarkMode ? "#93c5fd" : "#475569";
  const cardBg = isDarkMode ? "rgba(30, 58, 138, 0.5)" : "rgba(255, 255, 255, 0.8)";
  const cardBorder = isDarkMode ? "1px solid rgba(59, 130, 246, 0.3)" : "1px solid rgba(59, 130, 246, 0.2)";
  const tableRowBg = isDarkMode ? "rgba(59, 130, 246, 0.1)" : "rgba(59, 130, 246, 0.05)";

  const getStatusColor = (status) => {
    return status === "active" ? "#10b981" : "#ef4444";
  };

  const filteredUsers = users.filter(
    (user) =>
      user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const updateUser = async (id, fields, message) => {
    try {
      const res = await apiAdminUpdateUser(id, fields);
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...res.user } : u)));
      addNotification(message, "success");
    } catch (err) {
      addNotification(err.message, "error");
    }
  };

  const toggleUserStatus = (user) =>
    updateUser(user.id, { status: user.status === "active" ? "blocked" : "active" },
      user.status === "active" ? "User blocked" : "User unblocked");

  const toggleUserRole = (user) =>
    updateUser(user.id, { role: user.role === "admin" ? "user" : "admin" }, "Role updated");

  const resetPassword = (user) => {
    const password = window.prompt(`New password for ${user.email} (8+ characters, upper, lower, number):`);
    if (password) updateUser(user.id, { password }, "Password reset. The user must sign in again.");
  };

  const deleteUser = async (user) => {
    if (!window.confirm(`Delete ${user.email} and all of their analyses and recordings? This cannot be undone.`)) return;
    try {
      await apiAdminDeleteUser(user.id);
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
      addNotification("User deleted", "success");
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
                User Management
              </h1>
              <p style={{ color: textSecondary, marginTop: "5px" }}>
                Total Users: {users.length}
              </p>
            </div>
            <Link
              to="/admin/users/add"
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
              Add User
            </Link>
          </div>

          {/* Search */}
          <div
            style={{
              background: cardBg,
              border: cardBorder,
              borderRadius: "16px",
              padding: "15px",
              marginBottom: "20px",
              display: "flex",
              alignItems: "center",
              gap: "10px",
            }}
          >
            <Search size={18} color={textSecondary} />
            <input
              type="text"
              placeholder="Search users..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                flex: 1,
                backgroundColor: "transparent",
                border: "none",
                color: textPrimary,
                fontSize: "14px",
                outline: "none",
              }}
            />
          </div>

          {/* Table */}
          <div
            style={{
              background: cardBg,
              border: cardBorder,
              borderRadius: "16px",
              backdropFilter: "blur(10px)",
              overflow: "hidden",
            }}
          >
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ borderBottom: cardBorder }}>
                    <th style={{ padding: "15px", textAlign: "left", color: textSecondary, fontWeight: "600", fontSize: "12px" }}>
                      Name
                    </th>
                    <th style={{ padding: "15px", textAlign: "left", color: textSecondary, fontWeight: "600", fontSize: "12px" }}>
                      Email
                    </th>
                    <th style={{ padding: "15px", textAlign: "left", color: textSecondary, fontWeight: "600", fontSize: "12px" }}>
                      Role
                    </th>
                    <th style={{ padding: "15px", textAlign: "left", color: textSecondary, fontWeight: "600", fontSize: "12px" }}>
                      Status
                    </th>
                    <th style={{ padding: "15px", textAlign: "left", color: textSecondary, fontWeight: "600", fontSize: "12px" }}>
                      Join Date
                    </th>
                    <th style={{ padding: "15px", textAlign: "left", color: textSecondary, fontWeight: "600", fontSize: "12px" }}>
                      Analyses
                    </th>
                    <th style={{ padding: "15px", textAlign: "left", color: textSecondary, fontWeight: "600", fontSize: "12px" }}>
                      Last Login
                    </th>
                    <th style={{ padding: "15px", textAlign: "center", color: textSecondary, fontWeight: "600", fontSize: "12px" }}>
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((user, idx) => (
                    <tr
                      key={user.id}
                      style={{
                        borderBottom: cardBorder,
                        backgroundColor: idx % 2 === 0 ? tableRowBg : "transparent",
                        transition: "all 0.3s ease",
                      }}
                      onMouseEnter={(e) => {
                        e.target.style.backgroundColor = isDarkMode
                          ? "rgba(59, 130, 246, 0.2)"
                          : "rgba(59, 130, 246, 0.1)";
                      }}
                      onMouseLeave={(e) => {
                        e.target.style.backgroundColor = idx % 2 === 0 ? tableRowBg : "transparent";
                      }}
                    >
                      <td style={{ padding: "15px", color: textPrimary, fontSize: "14px", fontWeight: "500" }}>
                        {user.name}
                      </td>
                      <td style={{ padding: "15px", color: textSecondary, fontSize: "14px" }}>
                        {user.email}
                      </td>
                      <td style={{ padding: "15px", color: textPrimary, fontSize: "14px" }}>
                        <span
                          style={{
                            backgroundColor: user.role === "admin" ? "#ef4444" : "#3b82f6",
                            color: "white",
                            padding: "4px 8px",
                            borderRadius: "4px",
                            fontSize: "12px",
                            fontWeight: "600",
                          }}
                        >
                          {user.role === "admin" ? "Admin" : "User"}
                        </span>
                      </td>
                      <td style={{ padding: "15px" }}>
                        <span
                          style={{
                            color: getStatusColor(user.status),
                            fontSize: "13px",
                            fontWeight: "600",
                          }}
                        >
                          {user.status === "active" ? "Active" : "Blocked"}
                        </span>
                      </td>
                      <td style={{ padding: "15px", color: textSecondary, fontSize: "14px" }}>
                        {formatDate(user.created_at)}
                      </td>
                      <td style={{ padding: "15px", color: textSecondary, fontSize: "14px" }}>
                        {user.analysis_count}
                      </td>
                      <td style={{ padding: "15px", color: textSecondary, fontSize: "14px" }}>
                        {formatDateTime(user.last_login_at) || "-"}
                      </td>
                      <td style={{ padding: "15px", textAlign: "center" }}>
                        <button
                          onClick={() => toggleUserStatus(user)}
                          style={{
                            backgroundColor: "transparent",
                            border: "none",
                            color: "#3b82f6",
                            cursor: "pointer",
                            marginRight: "10px",
                            transition: "all 0.3s ease",
                          }}
                          onMouseEnter={(e) => {
                            e.target.style.transform = "scale(1.2)";
                          }}
                          onMouseLeave={(e) => {
                            e.target.style.transform = "scale(1)";
                          }}
                          title={user.status === "active" ? "Block user" : "Unblock user"}
                        >
                          <Edit2 size={16} />
                        </button>
                        <button
                          onClick={() => toggleUserRole(user)}
                          style={{ backgroundColor: "transparent", border: "none", color: "#8b5cf6", cursor: "pointer", marginRight: "10px" }}
                          title={user.role === "admin" ? "Make regular user" : "Make admin"}
                        >
                          <Shield size={16} />
                        </button>
                        <button
                          onClick={() => resetPassword(user)}
                          style={{ backgroundColor: "transparent", border: "none", color: "#f59e0b", cursor: "pointer", marginRight: "10px" }}
                          title="Reset password"
                        >
                          <Key size={16} />
                        </button>
                        <button
                          onClick={() => deleteUser(user)}
                          style={{
                            backgroundColor: "transparent",
                            border: "none",
                            color: "#ef4444",
                            cursor: "pointer",
                            transition: "all 0.3s ease",
                          }}
                          onMouseEnter={(e) => {
                            e.target.style.transform = "scale(1.2)";
                          }}
                          onMouseLeave={(e) => {
                            e.target.style.transform = "scale(1)";
                          }}
                          title="Delete"
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </main>

      {showAdd && (
        <div
          style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0, 0, 0, 0.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: "20px" }}
          onClick={closeAdd}
        >
          <form
            onSubmit={handleCreate}
            onClick={(e) => e.stopPropagation()}
            style={{ background: isDarkMode ? "rgba(15, 23, 42, 0.98)" : "white", border: cardBorder, borderRadius: "16px", padding: "28px", width: "100%", maxWidth: "420px", display: "grid", gap: "14px" }}
          >
            <h2 style={{ margin: 0, color: textPrimary, fontSize: "20px" }}>Add User</h2>
            {[
              { key: "name", label: "Full name", type: "text" },
              { key: "email", label: "Email", type: "email" },
              { key: "password", label: "Password (8+ characters, upper, lower, number)", type: "password" },
            ].map((f) => (
              <input
                key={f.key}
                type={f.type}
                placeholder={f.label}
                value={newUser[f.key]}
                onChange={(e) => setNewUser({ ...newUser, [f.key]: e.target.value })}
                required
                style={{ padding: "12px", borderRadius: "8px", border: "1px solid rgba(59, 130, 246, 0.4)", backgroundColor: isDarkMode ? "rgba(30, 58, 138, 0.5)" : "rgba(59, 130, 246, 0.1)", color: textPrimary, fontSize: "14px" }}
              />
            ))}
            <select
              value={newUser.role}
              onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
              style={{ padding: "12px", borderRadius: "8px", border: "1px solid rgba(59, 130, 246, 0.4)", backgroundColor: isDarkMode ? "rgba(30, 58, 138, 0.5)" : "rgba(59, 130, 246, 0.1)", color: textPrimary, fontSize: "14px" }}
            >
              <option value="user">User</option>
              <option value="admin">Admin</option>
            </select>
            <div style={{ display: "flex", gap: "10px" }}>
              <button type="submit" disabled={isSaving} style={{ flex: 1, padding: "12px", border: "none", borderRadius: "8px", backgroundColor: "#3b82f6", color: "white", fontWeight: "600", cursor: isSaving ? "not-allowed" : "pointer" }}>
                {isSaving ? "Creating..." : "Create User"}
              </button>
              <button type="button" onClick={closeAdd} style={{ flex: 1, padding: "12px", borderRadius: "8px", backgroundColor: "transparent", color: "#3b82f6", border: "1px solid rgba(59, 130, 246, 0.3)", fontWeight: "600", cursor: "pointer" }}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
