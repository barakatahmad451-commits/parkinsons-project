// "Continue with Google" button (Google Identity Services). Hidden until the server has a Google Client ID.
import { useEffect, useRef, useState } from "react";
import { apiConfig } from "../utils/api";

const SCRIPT_SRC = "https://accounts.google.com/gsi/client";
let scriptPromise = null;

function loadGoogleScript() {
  if (window.google && window.google.accounts) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = SCRIPT_SRC;
      s.async = true;
      s.defer = true;
      s.onload = resolve;
      s.onerror = () => {
        scriptPromise = null;
        reject(new Error("Could not load Google sign-in"));
      };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

export default function GoogleButton({ onCredential, isDarkMode, text = "continue_with" }) {
  const holder = useRef(null);
  const callbackRef = useRef(onCredential);
  const [clientId, setClientId] = useState(null);

  useEffect(() => {
    callbackRef.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    let cancelled = false;
    apiConfig()
      .then((cfg) => {
        if (!cancelled && cfg && cfg.google_client_id) setClientId(cfg.google_client_id);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!clientId || !holder.current) return undefined;
    let cancelled = false;
    loadGoogleScript()
      .then(() => {
        if (cancelled || !holder.current) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (resp) => resp && resp.credential && callbackRef.current(resp.credential),
        });
        holder.current.innerHTML = "";
        const width = Math.max(200, Math.min(400, holder.current.offsetWidth || 320));
        window.google.accounts.id.renderButton(holder.current, {
          theme: isDarkMode ? "filled_black" : "outline",
          size: "large",
          text,
          shape: "rectangular",
          width,
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [clientId, isDarkMode, text]);

  if (!clientId) return null;
  const line = { flex: 1, height: "1px", backgroundColor: "rgba(148, 163, 184, 0.35)" };
  return (
    <div style={{ marginTop: "20px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px" }}>
        <div style={line} />
        <span style={{ fontSize: "12px", fontWeight: "600", color: isDarkMode ? "#93c5fd" : "#475569" }}>OR</span>
        <div style={line} />
      </div>
      <div ref={holder} style={{ display: "flex", justifyContent: "center", width: "100%", minHeight: "44px" }} />
    </div>
  );
}
