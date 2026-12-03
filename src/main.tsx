import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App.tsx";
import "./index.css";

// Register Service Worker for full offline & PWA support
if (typeof window !== "undefined" && "serviceWorker" in navigator) {
  registerSW({
    immediate: true,
    onOfflineReady() {
      try {
        window.dispatchEvent(new CustomEvent("pailms:offline-ready"));
      } catch {
        // ignore
      }
    },
    onNeedRefresh() {
      // autoUpdate strategy refreshes automatically when new SW takes control
    },
    onRegisterError(error) {
      console.warn("[PWA] Service worker registration skipped/failed:", error);
    },
  });
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
