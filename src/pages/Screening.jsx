import { useNavigate } from "react-router-dom";
import { Mic, Upload } from "lucide-react";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { useAuth } from "../context/AuthContext";
import { useDarkMode } from "../context/DarkModeContext";

export default function Screening() {
  const { isDarkMode } = useDarkMode();
  const navigate = useNavigate();
  const { user } = useAuth();

  const bgGradient = isDarkMode
    ? "linear-gradient(135deg, #0f1729 0%, rgba(20, 45, 100, 0.8) 100%)"
    : "linear-gradient(135deg, #f0f4f8 0%, #e0eaf5 100%)";

  const textPrimary = isDarkMode ? "white" : "#0f1729";
  const textSecondary = isDarkMode ? "#93c5fd" : "#475569";
  const cardBg = isDarkMode ? "rgba(30, 58, 138, 0.5)" : "rgba(255, 255, 255, 0.8)";
  const cardBorder = isDarkMode ? "1px solid rgba(59, 130, 246, 0.3)" : "1px solid rgba(59, 130, 246, 0.2)";

  // Real analysis needs an account (results and recordings are saved per user).
  const startScreening = () => navigate(user ? "/new-analysis" : "/login");

  return (
    <div style={{ background: bgGradient, minHeight: "100vh" }}>
      <Navbar />
      
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes pulseGlow {
          0%, 100% { box-shadow: 0 0 20px rgba(59, 130, 246, 0.4); }
          50% { box-shadow: 0 0 40px rgba(59, 130, 246, 0.6); }
        }
        .mode-card { animation: fadeIn 0.5s ease-out; }
        .recording-pulse { animation: pulseGlow 1.5s ease-in-out infinite; }
        @media (max-width: 768px) {
          .screening-container { padding: 40px 20px !important; }
          .screening-title { font-size: 28px !important; }
          .screening-grid { grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)) !important; gap: 20px !important; }
          .screening-card { padding: 25px !important; }
          .screening-icon { width: 50px !important; }
        }
      `}</style>
      
      <div className="screening-container" style={{ padding: "clamp(30px, 5vw, 60px) clamp(16px, 3vw, 40px)", maxWidth: "1000px", margin: "0 auto" }}>
        <h1 className="screening-title" style={{ fontSize: "clamp(28px, 6vw, 36px)", fontWeight: "bold", color: textPrimary, marginBottom: "clamp(25px, 5vw, 40px)", textAlign: "center" }}>
          Voice Screening
        </h1>

        {(
          <div className="screening-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(clamp(220px, 100%, 300px), 1fr))", gap: "clamp(20px, 4vw, 30px)" }}>
            {/* Record Option */}
            <div
              className="mode-card screening-card"
              onClick={startScreening}
              style={{
                backgroundColor: cardBg,
                border: cardBorder,
                padding: "clamp(20px, 4vw, 40px)",
                borderRadius: "12px",
                textAlign: "center",
                cursor: "pointer",
                transition: "all 0.3s ease",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = "translateY(-8px)";
                e.currentTarget.style.boxShadow = isDarkMode 
                  ? "0 20px 40px rgba(59, 130, 246, 0.3)" 
                  : "0 20px 40px rgba(59, 130, 246, 0.2)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = "translateY(0)";
                e.currentTarget.style.boxShadow = "none";
              }}
            >
              <Mic size={64} color="#3b82f6" style={{ margin: "0 auto 20px" }} />
              <h2 style={{ fontSize: "24px", fontWeight: "600", color: textPrimary, marginBottom: "12px" }}>
                Record Your Voice
              </h2>
              <p style={{ color: textSecondary, marginBottom: "20px" }}>
                Record directly from your microphone. Takes about 1-2 minutes.
              </p>
              <div style={{
                backgroundColor: "#3b82f6",
                color: "white",
                padding: "10px 20px",
                borderRadius: "8px",
                fontWeight: "600",
                display: "inline-block"
              }}>
                Get Started
              </div>
            </div>

            {/* Upload Option */}
            <div
              className="mode-card"
              onClick={startScreening}
              style={{
                backgroundColor: cardBg,
                border: cardBorder,
                padding: "40px",
                borderRadius: "12px",
                textAlign: "center",
                cursor: "pointer",
                transition: "all 0.3s ease",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = "translateY(-8px)";
                e.currentTarget.style.boxShadow = isDarkMode 
                  ? "0 20px 40px rgba(59, 130, 246, 0.3)" 
                  : "0 20px 40px rgba(59, 130, 246, 0.2)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = "translateY(0)";
                e.currentTarget.style.boxShadow = "none";
              }}
            >
              <Upload size={64} color="#10b981" style={{ margin: "0 auto 20px" }} />
              <h2 style={{ fontSize: "24px", fontWeight: "600", color: textPrimary, marginBottom: "12px" }}>
                Upload Audio
              </h2>
              <p style={{ color: textSecondary, marginBottom: "20px" }}>
                Upload a pre-recorded audio file from your device.
              </p>
              <div style={{
                backgroundColor: "#10b981",
                color: "white",
                padding: "10px 20px",
                borderRadius: "8px",
                fontWeight: "600",
                display: "inline-block"
              }}>
                Browse Files
              </div>
            </div>
          </div>
        )}
      </div>
      <Footer isAuthenticated={false} />
    </div>
  );
}
