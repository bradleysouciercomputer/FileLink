import React from "react";
import { createRoot } from "react-dom/client";
import "@m3e/web/theme";
import App from "./App.jsx";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
