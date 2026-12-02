import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";
import ScrollToTop from "./components/ScrollToTop";
import { DarkModeProvider } from "./context/DarkModeContext";
import { NotificationProvider } from "./context/NotificationContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { Spinner } from "./components/LoadingComponents";

// Public Pages
import Home from "./pages/Home";
import About from "./pages/About";
import Technology from "./pages/Technology";
import Screening from "./pages/Screening";
import ForProfessionals from "./pages/ForProfessionals";
import Contact from "./pages/Contact";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import AdminLogin from "./pages/AdminLogin";
import NotFound from "./pages/NotFound";

// Protected Pages
import Dashboard from "./pages/Dashboard";
import NewAnalysis from "./pages/NewAnalysis";
import MyReports from "./pages/MyReports";
import Profile from "./pages/Profile";

// Admin Pages
import AdminDashboard from "./pages/Admin/AdminDashboard";
import UserManagement from "./pages/Admin/UserManagement";
import DocumentationManager from "./pages/Admin/DocumentationManager";
import AdminSettings from "./pages/Admin/AdminSettings";
import AdminAnalytics from "./pages/Admin/AdminAnalytics";
import ContentManager from "./pages/Admin/ContentManager";
import AdminReports from "./pages/Admin/AdminReports";

function AppRoutes() {
  const { user, ready, signOut, isAdmin } = useAuth();

  // Pages (Navbar, admin sidebar) call setIsLoggedIn(false) to log out.
  const setLoggedIn = (value) => {
    if (!value) signOut();
  };

  if (!ready) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#0f1729" }}>
        <Spinner size="lg" />
      </div>
    );
  }

  const isLoggedIn = !!user;
  const userPage = (Page) => (isLoggedIn ? <Page setIsLoggedIn={setLoggedIn} /> : <Navigate to="/login" />);
  const adminPage = (Page, props = {}) =>
    isAdmin ? <Page setIsLoggedIn={setLoggedIn} {...props} /> : <Navigate to="/admin-login" />;

  return (
    <Router basename="/parkinsons-project">
      <ScrollToTop />
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<About />} />
        <Route path="/technology" element={<Technology />} />
        <Route path="/screening" element={<Screening />} />
        <Route path="/for-professionals" element={<ForProfessionals />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/admin-login" element={<AdminLogin />} />

        {/* Protected Routes */}
        <Route path="/dashboard" element={userPage(Dashboard)} />
        <Route path="/new-analysis" element={userPage(NewAnalysis)} />
        <Route path="/my-reports" element={userPage(MyReports)} />
        <Route path="/profile" element={userPage(Profile)} />

        {/* Admin Routes */}
        <Route path="/admin/dashboard" element={adminPage(AdminDashboard)} />
        <Route path="/admin/users" element={adminPage(UserManagement)} />
        <Route path="/admin/users/add" element={adminPage(UserManagement)} />
        <Route path="/admin/reports/analysis" element={adminPage(AdminReports, { view: "analysis" })} />
        <Route path="/admin/reports/export" element={adminPage(AdminReports, { view: "export" })} />
        <Route path="/admin/reports/activity" element={adminPage(AdminReports, { view: "activity" })} />
        <Route path="/admin/docs/fyp" element={adminPage(DocumentationManager)} />
        <Route path="/admin/settings" element={adminPage(AdminSettings)} />
        <Route path="/admin/analytics" element={adminPage(AdminAnalytics)} />
        <Route path="/admin/content" element={adminPage(ContentManager)} />

        {/* Catch all - show 404 page */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Router>
  );
}

export default function App() {
  return (
    <NotificationProvider>
      <DarkModeProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </DarkModeProvider>
    </NotificationProvider>
  );
}
