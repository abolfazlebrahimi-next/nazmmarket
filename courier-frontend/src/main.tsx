import "../../shared/goftino";
import PanelErrorBoundary from "../../shared/PanelErrorBoundary";
import React from "react";
import { createRoot } from "react-dom/client";
import CourierApp from "./CourierApp";
import { ConfirmHost } from "./confirm";
import "@fontsource-variable/vazirmatn";
import "./style.css";
import "./redesign.css";
import "./branding.css";
import "./workspace.css";
import "./mapWorkspace.css";
import "../../shared/formValidation";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <PanelErrorBoundary label="پنل پیک"><CourierApp />
    <ConfirmHost /></PanelErrorBoundary>
  </React.StrictMode>,
);
