import React from "react";
import ReactDOM from "react-dom/client";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { BrowserRouter } from "react-router-dom";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import { AuthProvider } from "./lib/auth";
import { ThemeProvider } from "./lib/theme";
import { ErrorBoundary } from "./lib/ErrorBoundary";
import App from "./App";
import "./index.css";

const convexUrl = import.meta.env.VITE_CONVEX_URL;
if (!convexUrl || typeof convexUrl !== "string") {
  throw new Error(
    "Missing VITE_CONVEX_URL environment variable. " +
    "Copy .env.example to .env.local and set your Convex deployment URL."
  );
}

const convex = new ConvexReactClient(convexUrl);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ConvexProvider client={convex}>
      <Theme theme={neutralTheme}>
        <BrowserRouter>
          <ErrorBoundary>
            <AuthProvider>
              <ThemeProvider>
                <App />
              </ThemeProvider>
            </AuthProvider>
          </ErrorBoundary>
        </BrowserRouter>
      </Theme>
    </ConvexProvider>
  </React.StrictMode>
);
