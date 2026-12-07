import React from "react";
import { createRoot } from "react-dom/client";
import CourierApp from "./CourierApp";
import { ConfirmHost } from "./confirm";
import "@fontsource-variable/vazirmatn";
import "./style.css";
import "./redesign.css";
import "./branding.css";
import "./workspace.css";
import "../../shared/formValidation";

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <CourierApp />
    <ConfirmHost />
  </React.StrictMode>,
);
