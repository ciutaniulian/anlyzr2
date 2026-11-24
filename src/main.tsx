import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./app/App";
import { extractErrorDetails, reportClientError } from "./services/clientErrorReporter";
import "./styles/globals.css";

window.addEventListener("error", (event) => {
  const details = extractErrorDetails(event.error, event.message || "Uncaught window error");
  reportClientError(details);
});

window.addEventListener("unhandledrejection", (event) => {
  const details = extractErrorDetails(event.reason, "Unhandled promise rejection");
  reportClientError(details);
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
