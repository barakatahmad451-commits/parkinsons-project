import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Mic, Upload, ArrowLeft, X } from "lucide-react";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { useDarkMode } from "../context/DarkModeContext";
import { useNotification } from "../context/NotificationContext";
import { VoiceRecorder } from "../components/VoiceRecorder";
import { VoiceUpload } from "../components/VoiceUpload";
import { Spinner } from "../components/LoadingComponents";
import { PredictionResults } from "../components/PredictionResults";
import { analyzeVoice } from "../utils/api";
import { generateReport } from "../utils/report";

const MAX_RECORDINGS = 5;
const VOWELS = ["a", "e", "i", "o", "u"];

export default function NewAnalysis({ setIsLoggedIn }) {
  const { isDarkMode } = useDarkMode();
  const navigate = useNavigate();
  const { addNotification } = useNotification();
  
  const [mode, setMode] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [prediction, setPrediction] = useState(null);
  const [recordings, setRecordings] = useState([]);
  const [errorMessage, setErrorMessage] = useState(null);

  const bgGradient = isDarkMode
    ? "linear-gradient(135deg, #0f1729 0%, rgba(20, 45, 100, 0.8) 100%)"
    : "linear-gradient(135deg, #f0f4f8 0%, #e0eaf5 100%)";

  const textPrimary = isDarkMode ? "white" : "#0f1729";
  const textSecondary = isDarkMode ? "#93c5fd" : "#475569";
  const cardBg = isDarkMode ? "rgba(30, 58, 138, 0.5)" : "rgba(255, 255, 255, 0.8)";
  const cardBorder = isDarkMode ? "1px solid rgba(59, 130, 246, 0.3)" : "1px solid rgba(59, 130, 246, 0.2)";

  const addRecording = (blob, name) => {
    setErrorMessage(null);
    setRecordings((prev) => (prev.length >= MAX_RECORDINGS ? prev : [...prev, { blob, name }]));
  };

  const handleRecordingComplete = (audioBlob) => {
    addRecording(audioBlob, `Recording ${recordings.length + 1}.webm`);
  };

  const handleFileSelected = (file) => {
    addRecording(file, file.name);
  };

  const removeRecording = (index) => {
    setRecordings((prev) => prev.filter((_, i) => i !== index));
  };

  const startAnalysis = async () => {
    if (recordings.length === 0 || isAnalyzing) return;
    setErrorMessage(null);
    setIsAnalyzing(true);
    addNotification("Starting voice analysis...", "info");
    try {
      const result = await analyzeVoice(recordings);
      setPrediction(result);
      addNotification(`Analysis complete! Status: ${result.status}`, "success");
    } catch (err) {
      setErrorMessage(err.message);
      addNotification(err.message, "error");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDownloadReport = () => {
    const reportContent = generateReport(prediction);
    const element = document.createElement('a');
    const file = new Blob([reportContent], { type: 'text/plain' });
    element.href = URL.createObjectURL(file);
    element.download = `PD-Analysis-Report-${new Date().toISOString().split('T')[0]}.txt`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    addNotification("Report downloaded successfully!", "success");
  };

  const handleViewFullReport = () => {
    navigate("/my-reports");
    addNotification("Opening reports...", "info");
  };

  const handleNewAnalysis = () => {
    setMode(null);
    setPrediction(null);
    setRecordings([]);
    setErrorMessage(null);
    setIsAnalyzing(false);
  };

  const handleBack = () => {
    setMode(null);
    setRecordings([]);
    setErrorMessage(null);
  };

  const modeOptions = [
    {
      key: "record",
      title: "Record Voice",
      description: "Record your voice directly using your microphone.",
      icon: Mic,
      color: "#3b82f6",
      buttonText: "Start Recording",
    },
    {
      key: "upload",
      title: "Upload Audio",
      description: "Upload pre-recorded vowel files (WAV, MP3, FLAC, M4A).",
      icon: Upload,
      color: "#10b981",
      buttonText: "Browse Files",
    },
  ];

  return (
    <div style={{ background: bgGradient, minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Navbar isAuthenticated={true} setIsLoggedIn={setIsLoggedIn} />

      <div style={{ flex: 1, padding: "clamp(30px, 5vw, 60px) clamp(16px, 3vw, 40px)", maxWidth: "1000px", margin: "0 auto", width: "100%" }}>
        {/* Header with Back Button */}
        {(mode || prediction) && (
          <button
            onClick={prediction ? handleNewAnalysis : handleBack}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              backgroundColor: "transparent",
              border: "none",
              color: "#3b82f6",
              fontSize: "14px",
              fontWeight: "600",
              cursor: "pointer",
              marginBottom: "20px",
              transition: "all 0.3s ease",
              padding: "8px 0",
            }}
            onMouseEnter={(e) => (e.target.style.color = "#2563eb")}
            onMouseLeave={(e) => (e.target.style.color = "#3b82f6")}
          >
            <ArrowLeft size={18} />
            {prediction ? "New Analysis" : "Back"}
          </button>
        )}

        {/* Main Content */}
        {!mode && !prediction ? (
          // Mode Selection Screen
          <>
            <h1 style={{ fontSize: "clamp(28px, 6vw, 40px)", fontWeight: "700", color: textPrimary, marginBottom: "12px", textAlign: "center", margin: "0 0 12px 0" }}>
              Start Voice Analysis
            </h1>
            <p style={{ fontSize: "16px", color: textSecondary, textAlign: "center", marginBottom: "40px" }}>
              Choose how you'd like to analyze your voice (3 to 5 vowels give the most reliable result)
            </p>

            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
              gap: "24px",
            }}>
              {modeOptions.map((option) => {
                const IconComponent = option.icon;
                return (
                  <div
                    key={option.key}
                    onClick={() => setMode(option.key)}
                    style={{
                      backgroundColor: cardBg,
                      border: cardBorder,
                      padding: "32px 24px",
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
                      e.currentTarget.style.borderColor = option.color;
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = "translateY(0)";
                      e.currentTarget.style.boxShadow = "none";
                      e.currentTarget.style.borderColor = cardBorder.split(" ")[0];
                    }}
                  >
                    <IconComponent size={56} color={option.color} style={{ margin: "0 auto 16px", display: "block" }} />
                    <h2 style={{ fontSize: "20px", fontWeight: "700", color: textPrimary, margin: "0 0 8px 0" }}>
                      {option.title}
                    </h2>
                    <p style={{ fontSize: "13px", color: textSecondary, margin: "0 0 20px 0" }}>
                      {option.description}
                    </p>
                    <div style={{
                      display: "inline-block",
                      backgroundColor: option.color,
                      color: "white",
                      padding: "10px 24px",
                      borderRadius: "8px",
                      fontWeight: "600",
                      fontSize: "13px",
                    }}>
                      {option.buttonText}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : isAnalyzing ? (
          // Analysis Screen
          <div>
            <h1 style={{ fontSize: "clamp(28px, 6vw, 40px)", fontWeight: "700", color: textPrimary, marginBottom: "40px", textAlign: "center" }}>
              Analyzing Your Voice
            </h1>
            <div style={{
              backgroundColor: cardBg,
              borderRadius: "12px",
              padding: "40px 24px",
              border: cardBorder,
              textAlign: "center",
            }}>
              <div style={{ display: "flex", justifyContent: "center" }}>
                <Spinner size="lg" />
              </div>
              <p style={{ fontSize: "16px", color: textSecondary, margin: "20px 0 0 0" }}>
                Analysing {recordings.length} recording{recordings.length === 1 ? "" : "s"}. This can take up to a minute...
              </p>
            </div>
          </div>
        ) : prediction ? (
          // Results Screen
          <div>
            <h1 style={{ fontSize: "clamp(28px, 6vw, 40px)", fontWeight: "700", color: textPrimary, marginBottom: "40px", textAlign: "center" }}>
              Analysis Results
            </h1>
            <PredictionResults
              prediction={prediction}
              isDarkMode={isDarkMode}
              onDownload={handleDownloadReport}
              onViewReport={handleViewFullReport}
              onNewAnalysis={handleNewAnalysis}
            />
          </div>
        ) : (
          // Input Screen
          <div>
            <h1 style={{ fontSize: "clamp(28px, 6vw, 40px)", fontWeight: "700", color: textPrimary, marginBottom: "12px", textAlign: "center" }}>
              {mode === "record" ? "Record Your Voice" : "Upload Audio Files"}
            </h1>
            <p style={{ fontSize: "16px", color: textSecondary, textAlign: "center", marginBottom: "40px" }}>
              {mode === "record"
                ? `Record up to ${MAX_RECORDINGS} vowels, one at a time. Next vowel: "${VOWELS[Math.min(recordings.length, MAX_RECORDINGS - 1)]}" (say it steadily, like "${VOWELS[Math.min(recordings.length, MAX_RECORDINGS - 1)].repeat(4)}")`
                : `Add up to ${MAX_RECORDINGS} vowel recordings (a, e, i, o, u), one at a time`}
            </p>

            {recordings.length < MAX_RECORDINGS ? (
              mode === "record" ? (
                <VoiceRecorder
                  onRecordingComplete={handleRecordingComplete}
                  isDarkMode={isDarkMode}
                  isProcessing={isAnalyzing}
                />
              ) : (
                <VoiceUpload
                  onFileSelected={handleFileSelected}
                  isDarkMode={isDarkMode}
                  isProcessing={isAnalyzing}
                />
              )
            ) : (
              <div style={{
                backgroundColor: cardBg,
                borderRadius: "12px",
                padding: "20px",
                border: cardBorder,
                textAlign: "center",
                color: textSecondary,
                fontSize: "14px",
              }}>
                Maximum of {MAX_RECORDINGS} recordings reached. Remove one to add another.
              </div>
            )}

            {recordings.length > 0 && (
              <div style={{
                backgroundColor: cardBg,
                borderRadius: "12px",
                padding: "24px",
                border: cardBorder,
                marginTop: "24px",
              }}>
                <h3 style={{ fontSize: "18px", fontWeight: "700", color: textPrimary, margin: "0 0 16px 0" }}>
                  Recordings ({recordings.length}/{MAX_RECORDINGS})
                </h3>

                {recordings.map((rec, index) => (
                  <div
                    key={`${rec.name}-${index}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "10px 12px",
                      marginBottom: "8px",
                      backgroundColor: isDarkMode ? "rgba(59, 130, 246, 0.1)" : "rgba(59, 130, 246, 0.05)",
                      borderRadius: "8px",
                    }}
                  >
                    <span style={{ fontSize: "14px", color: textPrimary, wordBreak: "break-word" }}>
                      {index + 1}. {rec.name}
                    </span>
                    <button
                      onClick={() => removeRecording(index)}
                      disabled={isAnalyzing}
                      style={{ backgroundColor: "transparent", border: "none", cursor: "pointer", padding: "4px", display: "flex" }}
                    >
                      <X size={18} color="#ef4444" />
                    </button>
                  </div>
                ))}

                {errorMessage && (
                  <div style={{
                    padding: "12px",
                    backgroundColor: "#fee2e2",
                    borderRadius: "8px",
                    margin: "16px 0",
                    color: "#991b1b",
                    fontSize: "13px",
                    fontWeight: "500",
                    border: "1px solid #fecaca",
                  }}>
                    {errorMessage}
                  </div>
                )}

                <button
                  onClick={startAnalysis}
                  disabled={isAnalyzing}
                  style={{
                    width: "100%",
                    marginTop: "12px",
                    padding: "12px",
                    backgroundColor: "#10b981",
                    color: "white",
                    border: "none",
                    borderRadius: "8px",
                    cursor: isAnalyzing ? "not-allowed" : "pointer",
                    fontSize: "14px",
                    fontWeight: "600",
                    transition: "all 0.3s ease",
                  }}
                  onMouseEnter={(e) => (e.target.style.backgroundColor = "#059669")}
                  onMouseLeave={(e) => (e.target.style.backgroundColor = "#10b981")}
                >
                  Analyze {recordings.length} Recording{recordings.length === 1 ? "" : "s"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <Footer />
    </div>
  );
}
